import { NextRequest, NextResponse } from "next/server";
import mysql, { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { getSessionUser } from "@/lib/auth";
import { getPool } from "@/lib/db";
import {
  appendBusinessProduct,
  deleteBusinessProduct,
  readBusinessProducts,
  readUserEntries,
  updateBusinessProduct,
} from "@/lib/userPlacesStore";

interface ProductRow extends RowDataPacket {
  id: number;
  name: string;
  price: string | number;
  description: string | null;
  image_url: string | null;
}

const FREE_TIER_PRODUCT_LIMIT = 25;

async function findOwnedBusiness(
  businessId: string,
  ownerEmail: string
): Promise<{ id: string; dbUrl?: string } | null> {
  const emailLower = ownerEmail.toLowerCase();
  const entries = await readUserEntries();
  const jsonMatch = entries.find(
    (e) => e.id === businessId && e.ownerEmail.toLowerCase() === emailLower
  );
  if (jsonMatch) {
    return { id: jsonMatch.id, dbUrl: jsonMatch.dbUrl };
  }

  if (businessId.startsWith("db-")) {
    const numId = Number(businessId.slice(3));
    if (Number.isFinite(numId)) {
      try {
        const pool = getPool();
        const [rows] = await pool.query<RowDataPacket[]>(
          `SELECT id FROM listings WHERE id = ? AND LOWER(host_contact) = ? AND category IN ('homestay', 'cultural_business') LIMIT 1`,
          [numId, emailLower]
        );
        if (rows.length > 0) {
          return { id: businessId };
        }
      } catch {
        // MySQL optional
      }
    }
  }

  return null;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const businessId = searchParams.get("businessId")?.trim() ?? "";

  if (!businessId) {
    return NextResponse.json({ ok: true, products: [] });
  }

  const entries = await readUserEntries();
  const business = entries.find((e) => e.id === businessId);

  // 1. If business has an external MySQL DB URL, query that directly
  if (business?.dbUrl && business.dbUrl.startsWith("mysql")) {
    try {
      const conn = await mysql.createConnection(business.dbUrl);
      const [rows] = await conn.query<ProductRow[]>(
        `SELECT id, name, price, description, image_url FROM products ORDER BY id DESC LIMIT 50`
      );
      await conn.end();
      return NextResponse.json({
        ok: true,
        products: rows.map((r) => ({
          id: String(r.id),
          name: r.name,
          price: Number(r.price),
          description: r.description ?? "",
          imageUrl: r.image_url ?? undefined,
        })),
      });
    } catch {
      return NextResponse.json({ ok: true, products: [] });
    }
  }

  // 2. Otherwise read from platform MySQL business_products + JSON fallback
  let dbProducts: Array<{
    id: string;
    name: string;
    price: number;
    description: string;
    imageUrl?: string;
  }> = [];

  try {
    const pool = getPool();
    const [rows] = await pool.query<ProductRow[]>(
      `SELECT id, name, price, description, image_url
       FROM business_products
       WHERE business_id = ?
       ORDER BY id DESC
       LIMIT 50`,
      [businessId]
    );
    dbProducts = rows.map((r) => ({
      id: `dbp-${r.id}`,
      name: r.name,
      price: Number(r.price),
      description: r.description ?? "",
      imageUrl: r.image_url ?? undefined,
    }));
  } catch {
    // MySQL optional
  }

  const jsonProducts = await readBusinessProducts(businessId);
  const merged = [
    ...jsonProducts.map((p) => ({
      id: p.id,
      name: p.name,
      price: p.price,
      description: p.description,
      imageUrl: p.imageUrl,
    })),
    ...dbProducts.filter(
      (dp) => !jsonProducts.some((jp) => jp.name === dp.name && jp.price === dp.price)
    ),
  ];

  return NextResponse.json({ ok: true, products: merged });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      businessId?: string;
      name?: string;
      price?: number;
      description?: string;
      imageUrl?: string;
    };

    const businessId = (body.businessId ?? "").trim();
    const name = (body.name ?? "").trim();
    const price = Number(body.price ?? 0);
    const description = (body.description ?? "").trim();
    const imageUrl = (body.imageUrl ?? "").trim() || undefined;

    if (!businessId || !name) {
      return NextResponse.json(
        { ok: false, error: "Business ID and product name are required." },
        { status: 400 }
      );
    }

    const business = await findOwnedBusiness(businessId, session.email);

    if (!business) {
      return NextResponse.json(
        { ok: false, error: "Business not found or unauthorized." },
        { status: 404 }
      );
    }

    // 1. External MySQL URL provided -> store in vendor's DB (unlimited)
    if (business.dbUrl) {
      if (!business.dbUrl.startsWith("mysql")) {
        return NextResponse.json(
          {
            ok: false,
            error: "Direct product table insertion currently supports mysql:// URLs.",
          },
          { status: 400 }
        );
      }

      const conn = await mysql.createConnection(business.dbUrl);
      await conn.query(`
        CREATE TABLE IF NOT EXISTS products (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          name VARCHAR(180) NOT NULL,
          price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          description TEXT,
          image_url VARCHAR(500) DEFAULT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id)
        ) ENGINE=InnoDB
      `);
      await conn.query(
        `INSERT INTO products (name, price, description, image_url) VALUES (?, ?, ?, ?)`,
        [name, Number.isFinite(price) ? price : 0, description, imageUrl ?? null]
      );
      await conn.end();

      return NextResponse.json({ ok: true }, { status: 201 });
    }

    // 2. Platform-managed storage (capped at 25 products per business on free tier)
    let dbCount = 0;
    try {
      const pool = getPool();
      const [countRows] = await pool.query<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM business_products WHERE business_id = ?`,
        [businessId]
      );
      dbCount = Number(countRows[0]?.cnt ?? 0);
    } catch {
      // MySQL optional
    }
    const jsonCount = (await readBusinessProducts(businessId)).length;
    if (Math.max(dbCount, jsonCount) >= FREE_TIER_PRODUCT_LIMIT) {
      return NextResponse.json(
        {
          ok: false,
          error: `Free platform storage is limited to ${FREE_TIER_PRODUCT_LIMIT} products. Add your own Database URL for unlimited products.`,
        },
        { status: 403 }
      );
    }

    let dbSaved = false;
    let jsonSaved = false;

    try {
      const pool = getPool();
      await pool.query(
        `INSERT INTO business_products (business_id, name, price, description, image_url)
         VALUES (?, ?, ?, ?, ?)`,
        [businessId, name, Number.isFinite(price) ? price : 0, description, imageUrl ?? null]
      );
      dbSaved = true;
    } catch {
      // MySQL optional; JSON store below persists locally
    }

    try {
      await appendBusinessProduct({
        id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        businessId,
        name,
        price: Number.isFinite(price) ? price : 0,
        description,
        imageUrl,
        createdAt: new Date().toISOString(),
      });
      jsonSaved = true;
    } catch {
      // Read-only filesystem in serverless production
    }

    if (!dbSaved && !jsonSaved) {
      return NextResponse.json(
        { ok: false, error: "Could not save product to database." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not save product.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      businessId?: string;
      productId?: string;
      name?: string;
      price?: number;
      description?: string;
      imageUrl?: string;
    };

    const businessId = (body.businessId ?? "").trim();
    const productId = (body.productId ?? "").trim();
    const name = body.name !== undefined ? body.name.trim() : undefined;
    const price = body.price !== undefined ? Number(body.price) : undefined;
    const description =
      body.description !== undefined ? body.description.trim() : undefined;
    const imageUrl =
      body.imageUrl !== undefined ? body.imageUrl.trim() : undefined;

    if (!businessId || !productId || (name === undefined && imageUrl === undefined)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Business ID, product ID, and either name or imageUrl are required.",
        },
        { status: 400 }
      );
    }

    const business = await findOwnedBusiness(businessId, session.email);
    if (!business) {
      return NextResponse.json(
        { ok: false, error: "Business not found or unauthorized." },
        { status: 404 }
      );
    }

    if (business.dbUrl && business.dbUrl.startsWith("mysql")) {
      const numId = Number(productId);
      if (Number.isFinite(numId)) {
        const conn = await mysql.createConnection(business.dbUrl);
        if (name !== undefined) {
          await conn.query<ResultSetHeader>(
            `UPDATE products SET name = ?, price = ?, description = ? WHERE id = ?`,
            [
              name,
              price !== undefined && Number.isFinite(price) ? price : 0,
              description ?? "",
              numId,
            ]
          );
        }
        if (imageUrl !== undefined) {
          await conn.query<ResultSetHeader>(
            `UPDATE products SET image_url = ? WHERE id = ?`,
            [imageUrl, numId]
          );
        }
        await conn.end();
        return NextResponse.json({ ok: true });
      }
    }

    if (productId.startsWith("dbp-")) {
      const numId = Number(productId.slice(4));
      if (Number.isFinite(numId)) {
        try {
          const pool = getPool();
          if (name !== undefined) {
            await pool.query(
              `UPDATE business_products SET name = ?, price = ?, description = ? WHERE id = ? AND business_id = ?`,
              [
                name,
                price !== undefined && Number.isFinite(price) ? price : 0,
                description ?? "",
                numId,
                businessId,
              ]
            );
          }
          if (imageUrl !== undefined) {
            await pool.query(
              `UPDATE business_products SET image_url = ? WHERE id = ? AND business_id = ?`,
              [imageUrl, numId, businessId]
            );
          }
        } catch {
          // MySQL optional
        }
      }
    }

    await updateBusinessProduct(productId, businessId, {
      ...(name !== undefined ? { name } : {}),
      ...(price !== undefined && Number.isFinite(price) ? { price } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(imageUrl !== undefined ? { imageUrl } : {}),
    }).catch(() => false);

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not update product." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const businessId = searchParams.get("businessId")?.trim() ?? "";
  const productId = searchParams.get("productId")?.trim() ?? "";

  if (!businessId || !productId) {
    return NextResponse.json(
      { ok: false, error: "Business ID and product ID are required." },
      { status: 400 }
    );
  }

  const business = await findOwnedBusiness(businessId, session.email);
  if (!business) {
    return NextResponse.json(
      { ok: false, error: "Business not found or unauthorized." },
      { status: 404 }
    );
  }

  if (business.dbUrl && business.dbUrl.startsWith("mysql")) {
    const numId = Number(productId);
    if (Number.isFinite(numId)) {
      const conn = await mysql.createConnection(business.dbUrl);
      await conn.query<ResultSetHeader>(`DELETE FROM products WHERE id = ?`, [numId]);
      await conn.end();
      return NextResponse.json({ ok: true });
    }
  }

  if (productId.startsWith("dbp-")) {
    const numId = Number(productId.slice(4));
    if (Number.isFinite(numId)) {
      try {
        const pool = getPool();
        await pool.query(
          `DELETE FROM business_products WHERE id = ? AND business_id = ?`,
          [numId, businessId]
        );
      } catch {
        // MySQL optional
      }
    }
  }

  await deleteBusinessProduct(productId, businessId).catch(() => false);
  return NextResponse.json({ ok: true });
}

import { NextRequest, NextResponse } from "next/server";
import { RowDataPacket } from "mysql2";
import { getSessionUser } from "@/lib/auth";
import { getPool } from "@/lib/db";
import {
  appendOrder,
  getOrderHistoryClearedAt,
  readUserOrders,
  setOrderHistoryClearedAt,
  type OrderRecord,
} from "@/lib/userPlacesStore";

interface ClearRow extends RowDataPacket {
  cleared_at: string;
}

interface OrderRow extends RowDataPacket {
  id: number;
  buyer_email: string;
  buyer_name: string;
  business_id: string;
  business_name: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: string | number;
  total_price: string | number;
  status: "confirmed" | "cancelled";
  created_at: Date;
}

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let clearedAt: string | null = null;
  let dbOrders: OrderRecord[] = [];
  try {
    const pool = getPool();
    const [clearRows] = await pool
      .query<ClearRow[]>(
        `SELECT cleared_at FROM order_history_clears WHERE LOWER(buyer_email) = ? LIMIT 1`,
        [session.email.toLowerCase()]
      )
      .catch(() => [[] as ClearRow[]]);
    if (clearRows[0]?.cleared_at) {
      clearedAt = clearRows[0].cleared_at;
    }

    const [rows] = await pool.query<OrderRow[]>(
      `SELECT id, buyer_email, buyer_name, business_id, business_name, product_id, product_name, quantity, unit_price, total_price, status, created_at
       FROM orders
       WHERE LOWER(buyer_email) = ?
       ORDER BY id DESC
       LIMIT 100`,
      [session.email.toLowerCase()]
    );
    dbOrders = rows.map((r) => ({
      id: `dbo-${r.id}`,
      buyerEmail: r.buyer_email,
      buyerName: r.buyer_name,
      businessId: r.business_id,
      businessName: r.business_name,
      productId: r.product_id,
      productName: r.product_name,
      quantity: r.quantity,
      unitPrice: Number(r.unit_price),
      totalPrice: Number(r.total_price),
      status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  } catch {
    // MySQL optional
  }

  if (!clearedAt) {
    clearedAt = await getOrderHistoryClearedAt(session.email);
  }
  const clearedAtMs = clearedAt ? new Date(clearedAt).getTime() : 0;

  const jsonOrders = await readUserOrders(session.email);
  const merged = [
    ...jsonOrders,
    ...dbOrders.filter(
      (doItem) =>
        !jsonOrders.some(
          (jo) =>
            jo.productId === doItem.productId &&
            jo.businessId === doItem.businessId &&
            jo.totalPrice === doItem.totalPrice
        )
    ),
  ].filter((o) =>
    clearedAtMs > 0 ? new Date(o.createdAt).getTime() > clearedAtMs : true
  );

  return NextResponse.json({ ok: true, orders: merged });
}

export async function DELETE() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const clearedAt = new Date().toISOString();

  try {
    const pool = getPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS order_history_clears (
        buyer_email VARCHAR(255) NOT NULL PRIMARY KEY,
        cleared_at VARCHAR(40) NOT NULL
      ) ENGINE=InnoDB
    `);
    await pool.query(
      `INSERT INTO order_history_clears (buyer_email, cleared_at)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE cleared_at = VALUES(cleared_at)`,
      [session.email.toLowerCase(), clearedAt]
    );
  } catch {
    // Fallback to JSON store below
  }

  await setOrderHistoryClearedAt(session.email, clearedAt).catch(() => {});

  return NextResponse.json({ ok: true, clearedAt });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Please sign in with Google to make a purchase." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      businessId?: string;
      businessName?: string;
      productId?: string;
      productName?: string;
      unitPrice?: number;
      quantity?: number;
    };

    const businessId = (body.businessId ?? "").trim();
    const businessName = (body.businessName ?? "").trim();
    const productId = (body.productId ?? "").trim();
    const productName = (body.productName ?? "").trim();
    const unitPrice = Math.max(0, Number(body.unitPrice ?? 0));
    const quantity = Math.max(1, Math.floor(Number(body.quantity ?? 1)));

    if (!businessId || !businessName || !productId || !productName) {
      return NextResponse.json(
        { ok: false, error: "Missing product or business details." },
        { status: 400 }
      );
    }

    const totalPrice = Number((unitPrice * quantity).toFixed(2));
    const order: OrderRecord = {
      id: `ord-${Date.now()}`,
      buyerEmail: session.email,
      buyerName: session.name,
      businessId,
      businessName,
      productId,
      productName,
      quantity,
      unitPrice,
      totalPrice,
      status: "confirmed",
      createdAt: new Date().toISOString(),
    };

    try {
      const pool = getPool();
      await pool.query(
        `INSERT INTO orders
          (buyer_email, buyer_name, business_id, business_name, product_id, product_name, quantity, unit_price, total_price, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed')`,
        [
          session.email,
          session.name,
          businessId,
          businessName,
          productId,
          productName,
          quantity,
          unitPrice,
          totalPrice,
        ]
      );
    } catch {
      // MySQL optional; JSON fallback persists locally
    }

    await appendOrder(order);

    return NextResponse.json({ ok: true, order }, { status: 201 });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to place order." },
      { status: 500 }
    );
  }
}

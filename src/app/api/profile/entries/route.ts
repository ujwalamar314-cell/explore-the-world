import { NextRequest, NextResponse } from "next/server";
import { ResultSetHeader, RowDataPacket } from "mysql2";
import { getSessionUser } from "@/lib/auth";
import { getPool } from "@/lib/db";
import {
  deleteUserEntry,
  readUserEntries,
  readUserPlaces,
  updateUserEntry,
} from "@/lib/userPlacesStore";

interface OwnerListingRow extends RowDataPacket {
  id: number;
  title: string;
  category: "homestay" | "guide" | "cultural_business" | "tourism_spot";
  description: string;
  country: string;
  city: string;
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const emailLower = user.email.toLowerCase();

  const jsonPlaces = (await readUserPlaces()).filter(
    (p) => p.ownerEmail?.toLowerCase() === emailLower
  );
  const jsonEntries = (await readUserEntries()).filter(
    (e) => e.ownerEmail.toLowerCase() === emailLower
  );

  const dbPlaces: Array<{
    id: string;
    name: string;
    description: string;
    city: string;
    country: string;
  }> = [];
  const dbBusinesses: Array<{
    id: string;
    name: string;
    description: string;
    city: string;
    country: string;
  }> = [];
  const dbGuides: Array<{
    id: string;
    name: string;
    description: string;
    city: string;
    country: string;
  }> = [];

  try {
    const pool = getPool();
    const [rows] = await pool.query<OwnerListingRow[]>(
      `SELECT id, title, category, description, country, city
       FROM listings
       WHERE LOWER(host_contact) = ?
       ORDER BY id DESC`,
      [emailLower]
    );

    for (const row of rows) {
      const item = {
        id: `db-${row.id}`,
        name: row.title,
        description: row.description,
        city: row.city,
        country: row.country,
      };
      if (row.category === "tourism_spot") {
        // Avoid duplicating if also present in JSON fallback with same title
        if (!jsonPlaces.some((p) => p.name === row.title && p.city === row.city)) {
          dbPlaces.push(item);
        }
      } else if (row.category === "guide") {
        dbGuides.push(item);
      } else {
        dbBusinesses.push(item);
      }
    }
  } catch {
    // MySQL optional
  }

  return NextResponse.json({
    ok: true,
    places: [
      ...jsonPlaces.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        city: p.city,
        country: p.country,
      })),
      ...dbPlaces,
    ],
    businesses: [
      ...jsonEntries
        .filter((e) => e.kind === "business")
        .map((e) => ({
          id: e.id,
          name: e.name,
          description: e.description,
          city: e.city ?? "",
          country: e.country ?? "",
        })),
      ...dbBusinesses,
    ],
    guides: [
      ...jsonEntries
        .filter((e) => e.kind === "guide")
        .map((e) => ({
          id: e.id,
          name: e.name,
          description: e.description,
          city: e.city ?? "",
          country: e.country ?? "",
        })),
      ...dbGuides,
    ],
  });
}

export async function PATCH(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    id?: string;
    name?: string;
    description?: string;
  };
  const id = (body.id ?? "").trim();
  const name = (body.name ?? "").trim();
  const description = (body.description ?? "").trim();

  if (!id || !name || !description) {
    return NextResponse.json(
      { ok: false, error: "Id, name, and description are required." },
      { status: 400 }
    );
  }

  let updatedInDb = false;
  if (id.startsWith("db-")) {
    const numericId = Number(id.slice(3));
    if (Number.isFinite(numericId)) {
      try {
        const pool = getPool();
        const [res] = await pool.query<ResultSetHeader>(
          `UPDATE listings SET title = ?, description = ? WHERE id = ? AND LOWER(host_contact) = ?`,
          [name, description, numericId, user.email.toLowerCase()]
        );
        updatedInDb = res.affectedRows > 0;
      } catch {
        // MySQL optional
      }
    }
  }

  const updatedJson = await updateUserEntry(id, user.email, { name, description });
  if (!updatedInDb && !updatedJson) {
    return NextResponse.json(
      { ok: false, error: "Entry not found or unauthorized." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return NextResponse.json({ ok: false, error: "Id is required." }, { status: 400 });
  }

  let deletedInDb = false;
  if (id.startsWith("db-")) {
    const numericId = Number(id.slice(3));
    if (Number.isFinite(numericId)) {
      try {
        const pool = getPool();
        const [res] = await pool.query<ResultSetHeader>(
          `DELETE FROM listings WHERE id = ? AND LOWER(host_contact) = ?`,
          [numericId, user.email.toLowerCase()]
        );
        deletedInDb = res.affectedRows > 0;
      } catch {
        // MySQL optional
      }
    }
  }

  const deletedJson = await deleteUserEntry(id, user.email);
  if (!deletedInDb && !deletedJson) {
    return NextResponse.json(
      { ok: false, error: "Entry not found or unauthorized." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}

import { NextRequest, NextResponse } from "next/server";
import { ResultSetHeader } from "mysql2";
import { getSessionUser } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { deleteUserPlace, updateUserPlace } from "@/lib/userPlacesStore";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await request.json()) as { name?: string; description?: string };
  const name = (body.name ?? "").trim();
  const description = (body.description ?? "").trim();

  if (!name || !description) {
    return NextResponse.json(
      { ok: false, error: "Name and description are required." },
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
          `UPDATE listings SET title = ?, description = ? WHERE id = ? AND host_contact = ?`,
          [name, description, numericId, user.email]
        );
        updatedInDb = res.affectedRows > 0;
      } catch {
        // MySQL optional
      }
    }
  }

  const updatedJson = await updateUserPlace(id, user.email, { name, description });
  if (!updatedInDb && !updatedJson) {
    return NextResponse.json(
      { ok: false, error: "Place not found or you do not have permission to edit it." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, place: updatedJson });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  let deletedInDb = false;
  if (id.startsWith("db-")) {
    const numericId = Number(id.slice(3));
    if (Number.isFinite(numericId)) {
      try {
        const pool = getPool();
        const [res] = await pool.query<ResultSetHeader>(
          `DELETE FROM listings WHERE id = ? AND host_contact = ?`,
          [numericId, user.email]
        );
        deletedInDb = res.affectedRows > 0;
      } catch {
        // MySQL optional
      }
    }
  }

  const deletedJson = await deleteUserPlace(id, user.email);
  if (!deletedInDb && !deletedJson) {
    return NextResponse.json(
      { ok: false, error: "Place not found or you do not have permission to delete it." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}

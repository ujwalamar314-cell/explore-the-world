import { NextRequest, NextResponse } from "next/server";
import mysql, { RowDataPacket } from "mysql2/promise";
import { getSessionUser } from "@/lib/auth";
import { getPool } from "@/lib/db";
import {
  appendUserEntry,
  readUserEntries,
  type UserEntry,
} from "@/lib/userPlacesStore";

interface BusinessRow extends RowDataPacket {
  id: number;
  title: string;
  category: "homestay" | "cultural_business";
  description: string;
  country: string;
  city: string;
  latitude: string | number;
  longitude: string | number;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isValidDbUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return ["mysql:", "mysql2:", "postgres:", "postgresql:"].includes(u.protocol);
  } catch {
    return false;
  }
}

async function reverseGeocode(lat: number, lng: number): Promise<{
  country: string;
  state: string;
  city: string;
}> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
      {
        headers: { "User-Agent": "ExploreTheWorldApp/1.0" },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) return { country: "World", state: "", city: "Location" };
    const data = (await res.json()) as {
      address?: {
        country?: string;
        state?: string;
        city?: string;
        town?: string;
        village?: string;
        county?: string;
      };
    };
    const addr = data.address ?? {};
    return {
      country: addr.country ?? "World",
      state: addr.state ?? "",
      city: addr.city ?? addr.town ?? addr.village ?? addr.county ?? "Location",
    };
  } catch {
    return { country: "World", state: "", city: "Location" };
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const cityParam = searchParams.get("city")?.trim().toLowerCase() ?? "";

  const hasCoords =
    latParam !== null &&
    lngParam !== null &&
    latParam !== "" &&
    lngParam !== "" &&
    !Number.isNaN(Number(latParam)) &&
    !Number.isNaN(Number(lngParam));

  const targetLat = hasCoords ? Number(latParam) : null;
  const targetLng = hasCoords ? Number(lngParam) : null;

  const jsonEntries = (await readUserEntries()).filter(
    (e) => e.kind === "business"
  );

  const dbBusinesses: Array<{
    id: string;
    name: string;
    businessType: "accommodation" | "shop";
    description: string;
    city: string;
    country: string;
    latitude: number;
    longitude: number;
    hasDb: boolean;
  }> = [];

  try {
    const pool = getPool();
    const [rows] = await pool.query<BusinessRow[]>(
      `SELECT id, title, category, description, country, city, latitude, longitude
       FROM listings
       WHERE category IN ('homestay', 'cultural_business')
       ORDER BY id DESC
       LIMIT 200`
    );

    for (const row of rows) {
      dbBusinesses.push({
        id: `db-${row.id}`,
        name: row.title,
        businessType: row.category === "homestay" ? "accommodation" : "shop",
        description: row.description,
        city: row.city,
        country: row.country,
        latitude: Number(row.latitude),
        longitude: Number(row.longitude),
        hasDb: false,
      });
    }
  } catch {
    // MySQL optional
  }

  const combined = [
    ...jsonEntries.map((e) => ({
      id: e.id,
      name: e.name,
      businessType: (e.businessType ?? "shop") as "accommodation" | "shop",
      description: e.description,
      city: e.city ?? "",
      country: e.country ?? "",
      latitude: e.latitude ?? 0,
      longitude: e.longitude ?? 0,
      hasDb: true,
    })),
    ...dbBusinesses,
  ];

  const withDistance = combined.map((b) => ({
    ...b,
    distanceKm:
      targetLat !== null && targetLng !== null
        ? Number(haversineKm(targetLat, targetLng, b.latitude, b.longitude).toFixed(2))
        : undefined,
  }));

  const accommodations = withDistance
    .filter((b) => {
      if (b.businessType !== "accommodation") return false;
      if (b.distanceKm !== undefined) return b.distanceKm <= 10;
      if (cityParam && b.city.toLowerCase() === cityParam) return true;
      return targetLat === null && !cityParam;
    })
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));

  const shops = withDistance
    .filter((b) => {
      if (b.businessType !== "shop") return false;
      if (b.distanceKm !== undefined) return b.distanceKm <= 1;
      if (cityParam && b.city.toLowerCase() === cityParam) return true;
      return targetLat === null && !cityParam;
    })
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));

  return NextResponse.json({
    ok: true,
    accommodations,
    shops,
  });
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "Please sign in with Google to add a business." },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      name?: string;
      description?: string;
      businessType?: "accommodation" | "shop";
      dbUrl?: string;
      latitude?: number;
      longitude?: number;
    };

    const name = (body.name ?? "").trim();
    const description = (body.description ?? "").trim();
    const businessType =
      body.businessType === "accommodation" ? "accommodation" : "shop";
    const dbUrl = (body.dbUrl ?? "").trim();
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);

    if (
      !name ||
      !description ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Business name, description, and valid coordinates are required.",
        },
        { status: 400 }
      );
    }

    if (dbUrl && !isValidDbUrl(dbUrl)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Please enter a valid database URL (e.g. mysql://... or postgresql://...) or leave it blank.",
        },
        { status: 400 }
      );
    }

    // If a MySQL URL is provided, attempt to initialize a products table in that DB
    if (dbUrl && dbUrl.startsWith("mysql")) {
      try {
        const conn = await mysql.createConnection(dbUrl);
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
        await conn.end();
      } catch {
        // Proceed even if remote DB isn't reachable during offline/local dev
      }
    }

    const geo = await reverseGeocode(latitude, longitude);
    const slug = `${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")}-${Date.now()}`;

    const entry: UserEntry = {
      id: `biz-${Date.now()}`,
      kind: "business",
      businessType,
      name,
      description,
      city: geo.city,
      state: geo.state,
      country: geo.country,
      latitude,
      longitude,
      dbUrl: dbUrl || undefined,
      ownerEmail: session.email,
      createdAt: new Date().toISOString(),
    };

    let dbSaved = false;
    let jsonSaved = false;

    try {
      const pool = getPool();
      const dbCategory =
        businessType === "accommodation" ? "homestay" : "cultural_business";
      await pool.query(
        `INSERT INTO listings
          (title, slug, category, description, country, city, latitude, longitude, price_per_unit, currency, price_unit, host_name, host_contact, rating, is_verified)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'USD', 'experience', ?, ?, 4.80, 0)`,
        [
          name,
          slug,
          dbCategory,
          description,
          geo.country,
          geo.city,
          latitude,
          longitude,
          session.name,
          session.email,
        ]
      );
      dbSaved = true;
    } catch {
      // Fallback to JSON store below
    }

    try {
      await appendUserEntry(entry);
      jsonSaved = true;
    } catch {
      // Read-only filesystem in serverless production
    }

    if (!dbSaved && !jsonSaved) {
      return NextResponse.json(
        { ok: false, error: "Failed to save business to database." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, business: entry }, { status: 201 });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to add business." },
      { status: 500 }
    );
  }
}

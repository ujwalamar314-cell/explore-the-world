import { NextRequest, NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { getSessionUser } from "@/lib/auth";
import { getPool } from "@/lib/db";
import {
  appendUserEntry,
  readUserEntries,
  type UserEntry,
} from "@/lib/userPlacesStore";

interface GuideRow extends RowDataPacket {
  id: number;
  title: string;
  description: string;
  country: string;
  city: string;
  address: string | null;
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
    (e) => e.kind === "guide"
  );

  const dbGuides: Array<{
    id: string;
    name: string;
    phone: string;
    description: string;
    city: string;
    country: string;
    latitude: number;
    longitude: number;
  }> = [];

  try {
    const pool = getPool();
    const [rows] = await pool.query<GuideRow[]>(
      `SELECT id, title, description, country, city, address, latitude, longitude
       FROM listings
       WHERE category = 'guide'
       ORDER BY id DESC
       LIMIT 200`
    );

    for (const row of rows) {
      const lat = Number(row.latitude);
      const lng = Number(row.longitude);
      const isDuplicate = jsonEntries.some(
        (e) =>
          e.name.toLowerCase() === row.title.toLowerCase() &&
          Math.abs((e.latitude ?? 0) - lat) < 0.0005 &&
          Math.abs((e.longitude ?? 0) - lng) < 0.0005
      );
      if (!isDuplicate) {
        dbGuides.push({
          id: `db-${row.id}`,
          name: row.title,
          phone: (row.address ?? "").trim(),
          description: row.description,
          city: row.city,
          country: row.country,
          latitude: lat,
          longitude: lng,
        });
      }
    }
  } catch {
    // MySQL optional
  }

  const combined = [
    ...jsonEntries.map((e) => ({
      id: e.id,
      name: e.name,
      phone: (e.phone ?? "").trim(),
      description: e.description,
      city: e.city ?? "",
      country: e.country ?? "",
      latitude: e.latitude ?? 0,
      longitude: e.longitude ?? 0,
    })),
    ...dbGuides,
  ];

  const withDistance = combined.map((g) => ({
    ...g,
    distanceKm:
      targetLat !== null && targetLng !== null
        ? Number(haversineKm(targetLat, targetLng, g.latitude, g.longitude).toFixed(2))
        : undefined,
  }));

  const guides = withDistance
    .filter((g) => {
      if (g.distanceKm !== undefined) return g.distanceKm <= 25;
      if (cityParam && g.city.toLowerCase() === cityParam) return true;
      return targetLat === null && !cityParam;
    })
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));

  return NextResponse.json({ ok: true, guides });
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "Please sign in with Google to register as a guide." },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      name?: string;
      phone?: string;
      description?: string;
      latitude?: number;
      longitude?: number;
    };

    const name = (body.name ?? "").trim();
    const phone = (body.phone ?? "").trim();
    const description = (body.description ?? "").trim();
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);

    if (
      !name ||
      !phone ||
      !description ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Guide name, phone number, description, and valid coordinates are required.",
        },
        { status: 400 }
      );
    }

    const geo = await reverseGeocode(latitude, longitude);
    const slug = `${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")}-guide-${Date.now()}`;

    const entry: UserEntry = {
      id: `guide-${Date.now()}`,
      kind: "guide",
      name,
      phone,
      description,
      city: geo.city,
      state: geo.state,
      country: geo.country,
      latitude,
      longitude,
      ownerEmail: session.email,
      createdAt: new Date().toISOString(),
    };

    let dbSaved = false;
    let jsonSaved = false;

    try {
      const pool = getPool();
      await pool.query(
        `INSERT INTO listings
          (title, slug, category, description, country, city, address, latitude, longitude, price_per_unit, currency, price_unit, host_name, host_contact, rating, is_verified)
         VALUES (?, ?, 'guide', ?, ?, ?, ?, ?, ?, 0, 'USD', 'day', ?, ?, 4.80, 0)`,
        [
          name,
          slug,
          description,
          geo.country,
          geo.city,
          phone,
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
        { ok: false, error: "Failed to save guide to database." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, guide: entry }, { status: 201 });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to register guide." },
      { status: 500 }
    );
  }
}

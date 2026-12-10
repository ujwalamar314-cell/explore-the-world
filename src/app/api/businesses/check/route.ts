import { NextRequest, NextResponse } from "next/server";
import { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { isShortMapsUrl, parseLocationInput } from "@/lib/locationParser";
import { readUserEntries } from "@/lib/userPlacesStore";

interface BusinessCoordRow extends RowDataPacket {
  id: number;
  title: string;
  city: string;
  country: string;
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

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { input?: string };
    const rawInput = (body.input ?? "").trim();

    if (!rawInput) {
      return NextResponse.json(
        { ok: false, error: "Please enter a latitude/longitude or Google Maps link." },
        { status: 400 }
      );
    }

    let coords = parseLocationInput(rawInput);

    if (!coords && isShortMapsUrl(rawInput)) {
      try {
        const res = await fetch(rawInput, {
          method: "GET",
          redirect: "follow",
          signal: AbortSignal.timeout(7000),
        });
        coords = parseLocationInput(res.url);
        if (!coords) {
          const html = await res.text();
          coords = parseLocationInput(html);
        }
      } catch {
        // Ignore network failure and fall through to parse error
      }
    }

    if (!coords) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Could not extract coordinates. Enter latitude, longitude or a valid Google Maps share link.",
        },
        { status: 400 }
      );
    }

    const { lat, lng } = coords;
    const EXISTING_THRESHOLD_KM = 0.15;

    // 1. Check MySQL listings for existing businesses
    try {
      const pool = getPool();
      const [rows] = await pool.query<BusinessCoordRow[]>(
        `SELECT id, title, city, country, latitude, longitude
         FROM listings
         WHERE category IN ('homestay', 'cultural_business')
           AND ABS(latitude - ?) < 0.01
           AND ABS(longitude - ?) < 0.01
         LIMIT 20`,
        [lat, lng]
      );

      for (const row of rows) {
        const dist = haversineKm(lat, lng, Number(row.latitude), Number(row.longitude));
        if (dist <= EXISTING_THRESHOLD_KM) {
          return NextResponse.json({
            ok: true,
            lat,
            lng,
            exists: true,
            existingBusiness: {
              id: `db-${row.id}`,
              name: row.title,
              city: row.city,
              country: row.country,
            },
          });
        }
      }
    } catch {
      // MySQL optional
    }

    // 2. Check user-entries JSON store for existing businesses
    const entries = await readUserEntries();
    for (const entry of entries) {
      if (
        entry.kind !== "business" ||
        entry.latitude === undefined ||
        entry.longitude === undefined
      ) {
        continue;
      }
      const dist = haversineKm(lat, lng, entry.latitude, entry.longitude);
      if (dist <= EXISTING_THRESHOLD_KM) {
        return NextResponse.json({
          ok: true,
          lat,
          lng,
          exists: true,
          existingBusiness: {
            id: entry.id,
            name: entry.name,
            city: entry.city ?? "",
            country: entry.country ?? "",
          },
        });
      }
    }

    return NextResponse.json({
      ok: true,
      lat,
      lng,
      exists: false,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request." },
      { status: 400 }
    );
  }
}

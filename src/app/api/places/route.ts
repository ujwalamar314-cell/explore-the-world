import { NextRequest, NextResponse } from "next/server";
import { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { CURATED_PLACES, PlaceCategory, PlaceItem } from "@/data/places";

interface ListingRow extends RowDataPacket {
  id: number;
  title: string;
  category: "homestay" | "guide" | "cultural_business" | "tourism_spot";
  description: string;
  country: string;
  city: string;
  latitude: string | number;
  longitude: string | number;
  price_per_unit: string | number;
  currency: string;
  price_unit: string;
  rating: string | number;
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const country = searchParams.get("country")?.trim() ?? "";
  const countryCode = searchParams.get("countryCode")?.trim() ?? "";
  const state = searchParams.get("state")?.trim() ?? "";
  const category = searchParams.get("category")?.trim() ?? "all";

  let dbPlaces: PlaceItem[] = [];

  try {
    const pool = getPool();
    const [rows] = await pool.query<ListingRow[]>(
      `SELECT id, title, category, description, country, city, latitude, longitude, price_per_unit, currency, price_unit, rating
       FROM listings
       WHERE category IN ('tourism_spot', 'homestay')
       ORDER BY rating DESC, id DESC
       LIMIT 200`
    );

    dbPlaces = rows.map((row) => ({
      id: `db-${row.id}`,
      name: row.title,
      category: row.category === "homestay" ? "accommodation" : "tourist_place",
      country: row.country,
      countryCode: "",
      state: row.city,
      city: row.city,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      description: row.description,
      priceLabel:
        row.category === "homestay" && Number(row.price_per_unit) > 0
          ? `${row.currency} ${Number(row.price_per_unit).toFixed(0)} / ${row.price_unit}`
          : undefined,
      rating: Number(row.rating) || 4.7,
    }));
  } catch {
    // MySQL is optional until initialized; fall back cleanly to curated places
  }

  const combined = [...dbPlaces, ...CURATED_PLACES];

  const filtered = combined.filter((place) => {
    if (category !== "all" && place.category !== (category as PlaceCategory)) {
      return false;
    }

    if (country || countryCode) {
      const matchesCountry =
        (countryCode && normalizeText(place.countryCode) === normalizeText(countryCode)) ||
        (country && normalizeText(place.country) === normalizeText(country));
      if (!matchesCountry) return false;
    }

    if (state) {
      const stateNorm = normalizeText(state);
      const placeStateNorm = normalizeText(place.state);
      const placeCityNorm = normalizeText(place.city);
      const matchesState =
        placeStateNorm.includes(stateNorm) ||
        stateNorm.includes(placeStateNorm) ||
        placeCityNorm === stateNorm;
      if (!matchesState) return false;
    }

    return true;
  });

  return NextResponse.json({
    places: filtered,
    total: filtered.length,
    source: dbPlaces.length > 0 ? "mysql+curated" : "curated",
  });
}

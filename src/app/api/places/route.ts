import { NextRequest, NextResponse } from "next/server";
import { ResultSetHeader, RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { CURATED_PLACES, PlaceCategory, PlaceItem } from "@/data/places";
import { appendUserPlace, readUserPlaces } from "@/lib/userPlacesStore";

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

interface OverpassElement {
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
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

async function fetchOverpassNearby(
  lat: number,
  lng: number,
  radiusKm: number
): Promise<PlaceItem[]> {
  // Cap Overpass search radius at 100km to keep queries fast
  const radiusMeters = Math.min(Math.max(radiusKm, 1), 100) * 1000;
  const query = `
    [out:json][timeout:6];
    (
      node["tourism"~"attraction|viewpoint|museum|hotel|guest_house|hostel|resort"](around:${radiusMeters},${lat},${lng});
      way["tourism"~"attraction|viewpoint|museum|hotel|guest_house|hostel|resort"](around:${radiusMeters},${lat},${lng});
    );
    out center 35;
  `;

  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { elements?: OverpassElement[] };
    const elements = data.elements ?? [];

    const items: PlaceItem[] = [];
    for (const el of elements) {
      const name = el.tags?.name?.trim();
      const elLat = el.lat ?? el.center?.lat;
      const elLng = el.lon ?? el.center?.lon;
      if (!name || elLat === undefined || elLng === undefined) continue;

      const tourism = el.tags?.tourism ?? "";
      const isStay = ["hotel", "guest_house", "hostel", "resort"].includes(tourism);
      items.push({
        id: `osm-${el.id}`,
        name,
        category: isStay ? "accommodation" : "tourist_place",
        country: el.tags?.["addr:country"] ?? "",
        countryCode: "",
        state: el.tags?.["addr:state"] ?? "",
        city: el.tags?.["addr:city"] ?? el.tags?.["addr:town"] ?? "Nearby",
        latitude: elLat,
        longitude: elLng,
        description:
          el.tags?.description ??
          `${tourism.replace("_", " ")} discovered nearby.`,
        rating: 4.5,
      });
    }
    return items;
  } catch {
    return [];
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const country = searchParams.get("country")?.trim() ?? "";
  const countryCode = searchParams.get("countryCode")?.trim() ?? "";
  const state = searchParams.get("state")?.trim() ?? "";
  const category = searchParams.get("category")?.trim() ?? "all";

  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const radiusParam = searchParams.get("radiusKm");

  const hasCoords =
    latParam !== null &&
    lngParam !== null &&
    latParam !== "" &&
    lngParam !== "" &&
    !Number.isNaN(Number(latParam)) &&
    !Number.isNaN(Number(lngParam));

  const targetLat = hasCoords ? Number(latParam) : null;
  const targetLng = hasCoords ? Number(lngParam) : null;
  const radiusKm =
    radiusParam && !Number.isNaN(Number(radiusParam))
      ? Math.max(1, Number(radiusParam))
      : 50;

  let dbPlaces: PlaceItem[] = [];

  try {
    const pool = getPool();
    const [rows] = await pool.query<ListingRow[]>(
      `SELECT id, title, category, description, country, city, latitude, longitude, price_per_unit, currency, price_unit, rating
       FROM listings
       WHERE category = 'tourism_spot'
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
    // MySQL is optional until initialized; fall back cleanly
  }

  const osmPlaces =
    targetLat !== null && targetLng !== null
      ? await fetchOverpassNearby(targetLat, targetLng, radiusKm)
      : [];

  const userPlaces = await readUserPlaces();
  const combined = [...dbPlaces, ...userPlaces, ...osmPlaces, ...CURATED_PLACES];

  // Deduplicate by lowercase name + city
  const seen = new Set<string>();
  const unique = combined.filter((p) => {
    const key = `${normalizeText(p.name)}|${normalizeText(p.city)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  let filtered: PlaceItem[] = unique.filter((place) => {
    if (place.category !== "tourist_place") {
      return false;
    }

    if (category !== "all" && place.category !== (category as PlaceCategory)) {
      return false;
    }

    if (targetLat !== null && targetLng !== null) {
      const dist = haversineKm(targetLat, targetLng, place.latitude, place.longitude);
      return dist <= radiusKm;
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

  if (targetLat !== null && targetLng !== null) {
    filtered = filtered
      .map((p) => ({
        ...p,
        distanceKm: Number(
          haversineKm(targetLat, targetLng, p.latitude, p.longitude).toFixed(1)
        ),
      }))
      .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
  }

  return NextResponse.json({
    places: filtered,
    total: filtered.length,
    source: osmPlaces.length > 0 ? "nearby+curated" : "curated",
  });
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

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "Please sign in with Google to add a place." },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      name?: string;
      description?: string;
      latitude?: number;
      longitude?: number;
    };

    const name = (body.name ?? "").trim();
    const description = (body.description ?? "").trim();
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);

    if (
      !name ||
      !description ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return NextResponse.json(
        { ok: false, error: "Place name, description, and valid coordinates are required." },
        { status: 400 }
      );
    }

    const geo = await reverseGeocode(latitude, longitude);
    const slug = `${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")}-${Date.now()}`;

    const newPlace: PlaceItem = {
      id: `user-${Date.now()}`,
      name,
      category: "tourist_place",
      country: geo.country,
      countryCode: "",
      state: geo.state,
      city: geo.city,
      latitude,
      longitude,
      description,
      rating: 4.8,
      ownerEmail: session.email,
    };

    let dbSaved = false;
    let jsonSaved = false;
    let savedId = `user-${Date.now()}`;

    // Save to MySQL if configured/running
    try {
      const pool = getPool();
      const [result] = await pool.query<ResultSetHeader>(
        `INSERT INTO listings
          (title, slug, category, description, country, city, latitude, longitude, price_per_unit, currency, price_unit, host_name, host_contact, rating, is_verified)
         VALUES (?, ?, 'tourism_spot', ?, ?, ?, ?, ?, 0, 'USD', 'experience', ?, ?, 4.80, 0)`,
        [
          name,
          slug,
          description,
          geo.country,
          geo.city,
          latitude,
          longitude,
          session.name,
          session.email,
        ]
      );
      if (result?.insertId) {
        savedId = `db-${result.insertId}`;
      }
      dbSaved = true;
    } catch {
      // Fallback to local JSON store below ensures persistence even without MySQL
    }

    const savedPlace: PlaceItem = {
      ...newPlace,
      id: savedId,
    };

    try {
      await appendUserPlace(savedPlace);
      jsonSaved = true;
    } catch {
      // Read-only filesystem in serverless production (e.g. Vercel)
    }

    if (!dbSaved && !jsonSaved) {
      return NextResponse.json(
        { ok: false, error: "Failed to save place to database." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, place: savedPlace }, { status: 201 });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to save place." },
      { status: 500 }
    );
  }
}

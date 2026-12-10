import { Suspense } from "react";
import { notFound } from "next/navigation";
import { RowDataPacket } from "mysql2";
import { CURATED_PLACES, type PlaceItem } from "@/data/places";
import { getPool } from "@/lib/db";
import { readUserPlaces } from "@/lib/userPlacesStore";
import PlaceDetailExperience from "@/components/PlaceDetailExperience";

interface ListingRow extends RowDataPacket {
  id: number;
  title: string;
  description: string;
  country: string;
  city: string;
  latitude: string | number;
  longitude: string | number;
  rating: string | number;
}

async function findPlaceById(id: string): Promise<PlaceItem | null> {
  const decodedId = decodeURIComponent(id);

  const curated = CURATED_PLACES.find((p) => p.id === decodedId);
  if (curated) return curated;

  const userPlaces = await readUserPlaces();
  const fromJson = userPlaces.find((p) => p.id === decodedId);
  if (fromJson) return fromJson;

  if (decodedId.startsWith("db-")) {
    const numId = Number(decodedId.slice(3));
    if (Number.isFinite(numId)) {
      try {
        const pool = getPool();
        const [rows] = await pool.query<ListingRow[]>(
          `SELECT id, title, description, country, city, latitude, longitude, rating
           FROM listings WHERE id = ? LIMIT 1`,
          [numId]
        );
        if (rows[0]) {
          const row = rows[0];
          return {
            id: `db-${row.id}`,
            name: row.title,
            category: "tourist_place",
            country: row.country,
            countryCode: "",
            state: "",
            city: row.city,
            latitude: Number(row.latitude),
            longitude: Number(row.longitude),
            description: row.description,
            rating: Number(row.rating) || 4.7,
          };
        }
      } catch {
        // MySQL optional
      }
    }
  }

  return null;
}

async function PlaceDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const place = await findPlaceById(id);

  if (!place) {
    notFound();
  }

  return <PlaceDetailExperience place={place} />;
}

export default function PlaceDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex h-dvh w-full items-center justify-center bg-black text-sm text-[#d6d3d1]">
          Loading place...
        </main>
      }
    >
      <PlaceDetailLoader params={props.params} />
    </Suspense>
  );
}

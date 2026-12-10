import { Suspense } from "react";
import { notFound } from "next/navigation";
import { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { readUserEntries } from "@/lib/userPlacesStore";
import ShopExperience, { type ShopBusiness } from "@/components/ShopExperience";

interface BizRow extends RowDataPacket {
  id: number;
  title: string;
  category: "homestay" | "cultural_business";
  description: string;
  city: string;
  country: string;
}

async function findBusinessById(id: string): Promise<ShopBusiness | null> {
  const decodedId = decodeURIComponent(id);

  const entries = await readUserEntries();
  const fromJson = entries.find(
    (e) => e.id === decodedId && e.kind === "business"
  );
  if (fromJson) {
    return {
      id: fromJson.id,
      name: fromJson.name,
      businessType: fromJson.businessType ?? "shop",
      description: fromJson.description,
      city: fromJson.city ?? "",
      country: fromJson.country ?? "",
    };
  }

  if (decodedId.startsWith("db-")) {
    const numId = Number(decodedId.slice(3));
    if (Number.isFinite(numId)) {
      try {
        const pool = getPool();
        const [rows] = await pool.query<BizRow[]>(
          `SELECT id, title, category, description, city, country
           FROM listings
           WHERE id = ? AND category IN ('homestay', 'cultural_business')
           LIMIT 1`,
          [numId]
        );
        if (rows[0]) {
          const r = rows[0];
          return {
            id: `db-${r.id}`,
            name: r.title,
            businessType: r.category === "homestay" ? "accommodation" : "shop",
            description: r.description,
            city: r.city,
            country: r.country,
          };
        }
      } catch {
        // MySQL optional
      }
    }
  }

  return null;
}

async function ShopLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { id } = await params;
  const { from } = await searchParams;

  const business = await findBusinessById(id);
  if (!business) {
    notFound();
  }

  const backHref = from ? `/place/${encodeURIComponent(from)}` : "/explore";

  return <ShopExperience business={business} backHref={backHref} />;
}

export default function ShopPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex h-dvh w-full items-center justify-center bg-black text-sm text-[#d6d3d1]">
          Loading store...
        </main>
      }
    >
      <ShopLoader params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BedDouble, ExternalLink, MapPin, ShoppingBag } from "lucide-react";
import type { PlaceItem } from "@/data/places";

interface BusinessItem {
  id: string;
  name: string;
  businessType: "accommodation" | "shop";
  description: string;
  city: string;
  country: string;
  distanceKm?: number;
}

interface PlaceDetailExperienceProps {
  place: PlaceItem;
}

export default function PlaceDetailExperience({
  place,
}: PlaceDetailExperienceProps) {
  const [activeTab, setActiveTab] = useState<"accommodation" | "shop">(
    "accommodation"
  );
  const [accommodations, setAccommodations] = useState<BusinessItem[]>([]);
  const [shops, setShops] = useState<BusinessItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function loadNearbyBusinesses() {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          lat: String(place.latitude),
          lng: String(place.longitude),
          city: place.city,
        });
        const res = await fetch(`/api/businesses?${params.toString()}`);
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          accommodations?: BusinessItem[];
          shops?: BusinessItem[];
        };
        if (!cancelled) {
          setAccommodations(data.accommodations ?? []);
          setShops(data.shops ?? []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadNearbyBusinesses();
    return () => {
      cancelled = true;
    };
  }, [place.city, place.latitude, place.longitude]);

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${place.name}, ${place.city}, ${place.country}`
  )}`;

  const currentList = activeTab === "accommodation" ? accommodations : shops;

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-black px-5 py-6 text-[#f5f5f4] sm:px-10">
      {/* Top-left Back to Explore */}
      <div className="flex items-center">
        <Link
          href="/explore"
          className="inline-flex h-10 items-center gap-2 text-xs font-semibold text-[#f5f5f4] transition-opacity hover:opacity-80"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Explore</span>
        </Link>
      </div>

      {/* Non-scrollable page split: Left borderless scrollable description, Right glass box */}
      <div className="mx-auto flex h-[calc(100dvh-5.5rem)] max-w-6xl flex-col gap-6 pt-4 lg:flex-row lg:items-center lg:gap-10">
        {/* Left: Borderless, background-free scrollable info box */}
        <section
          aria-label="Place description"
          className="flex w-full flex-col justify-center lg:w-1/2"
        >
          <div className="max-h-[34dvh] overflow-y-auto pr-3 lg:max-h-[72dvh]">
            <h1 className="text-3xl font-bold tracking-tight text-[#f5f5f4] sm:text-4xl">
              {place.name}
            </h1>

            <p className="mt-2.5 flex items-center gap-1.5 text-sm text-[#d6d3d1]">
              <MapPin className="h-4 w-4 shrink-0 text-[#93c5fd]" aria-hidden="true" />
              <span>
                {[place.city, place.state, place.country]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </p>

            <p className="mt-5 text-base leading-relaxed text-[#e7e5e4]">
              {place.description}
            </p>

            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#93c5fd] transition-opacity hover:opacity-80"
            >
              <span>Open in Google Maps</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </section>

        {/* Right: Glass dialog box with switchable Accommodations & Shops */}
        <section
          aria-label="Accommodations and Shops"
          className="flex h-[46dvh] w-full flex-col rounded-3xl border border-white/20 bg-black/45 p-5 shadow-2xl backdrop-blur-xl sm:p-6 lg:h-[74dvh] lg:w-1/2"
        >
          {/* Switchable Tabs: no background or borders; selected enlarges ~2x and slides left */}
          <div
            role="tablist"
            aria-label="Business categories"
            className="relative h-14 w-full select-none overflow-hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "accommodation"}
              onClick={() => setActiveTab("accommodation")}
              style={{
                left: activeTab === "accommodation" ? "0%" : "100%",
                transform:
                  activeTab === "accommodation"
                    ? "translateX(0%) translateY(-50%)"
                    : "translateX(-100%) translateY(-50%)",
                fontSize: activeTab === "accommodation" ? "1.35rem" : "0.8rem",
                transition:
                  "left 700ms cubic-bezier(0.22, 1, 0.36, 1), transform 700ms cubic-bezier(0.22, 1, 0.36, 1), font-size 700ms cubic-bezier(0.22, 1, 0.36, 1), color 400ms ease",
              }}
              className={`absolute top-1/2 inline-flex cursor-pointer items-center gap-2 whitespace-nowrap motion-reduce:transition-none ${
                activeTab === "accommodation"
                  ? "font-bold text-[#f5f5f4]"
                  : "font-medium text-[#a8a29e] hover:text-[#f5f5f4]"
              }`}
            >
              <BedDouble className="h-[1em] w-[1em] shrink-0" aria-hidden="true" />
              <span>Accommodations</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "shop"}
              onClick={() => setActiveTab("shop")}
              style={{
                left: activeTab === "shop" ? "0%" : "100%",
                transform:
                  activeTab === "shop"
                    ? "translateX(0%) translateY(-50%)"
                    : "translateX(-100%) translateY(-50%)",
                fontSize: activeTab === "shop" ? "1.35rem" : "0.8rem",
                transition:
                  "left 700ms cubic-bezier(0.22, 1, 0.36, 1), transform 700ms cubic-bezier(0.22, 1, 0.36, 1), font-size 700ms cubic-bezier(0.22, 1, 0.36, 1), color 400ms ease",
              }}
              className={`absolute top-1/2 inline-flex cursor-pointer items-center gap-2 whitespace-nowrap motion-reduce:transition-none ${
                activeTab === "shop"
                  ? "font-bold text-[#f5f5f4]"
                  : "font-medium text-[#a8a29e] hover:text-[#f5f5f4]"
              }`}
            >
              <ShoppingBag className="h-[1em] w-[1em] shrink-0" aria-hidden="true" />
              <span>Shops</span>
            </button>
          </div>

          {/* Scrollable list of clickable business cards (Name, Distance, Description only) */}
          <div className="mt-4 flex-1 overflow-y-auto pr-1">
            {loading ? (
              <p className="py-8 text-center text-xs text-[#d6d3d1]">
                Loading nearby {activeTab === "accommodation" ? "accommodations" : "shops"}...
              </p>
            ) : currentList.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#a8a29e]">
                No {activeTab === "accommodation" ? "accommodations" : "shops"} listed near{" "}
                {place.name} yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {currentList.map((biz) => (
                  <li key={biz.id}>
                    <Link
                      href={`/shop/${encodeURIComponent(biz.id)}?from=${encodeURIComponent(
                        place.id
                      )}`}
                      className="block cursor-pointer rounded-2xl border border-white/15 bg-white/[0.04] p-4 transition-colors hover:border-white/30 hover:bg-white/[0.08]"
                    >
                      <h2 className="text-sm font-semibold text-[#f5f5f4]">
                        {biz.name}
                      </h2>
                      {(biz.city || biz.country || biz.distanceKm !== undefined) && (
                        <p className="mt-0.5 text-xs text-[#d6d3d1]">
                          {[
                            biz.city,
                            biz.country,
                            biz.distanceKm !== undefined
                              ? `${biz.distanceKm} km away`
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                      <p className="mt-2 text-xs leading-relaxed text-[#e7e5e4]">
                        {biz.description}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

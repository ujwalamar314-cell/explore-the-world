"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BedDouble, ExternalLink, MapPin, Phone, ShoppingBag, UserCheck } from "lucide-react";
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

interface GuideItem {
  id: string;
  name: string;
  phone: string;
  description: string;
  city: string;
  country: string;
  distanceKm?: number;
}

type DetailTab = "accommodation" | "shop" | "guide";

interface PlaceDetailExperienceProps {
  place: PlaceItem;
}

export default function PlaceDetailExperience({
  place,
}: PlaceDetailExperienceProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>("accommodation");
  const [accommodations, setAccommodations] = useState<BusinessItem[]>([]);
  const [shops, setShops] = useState<BusinessItem[]>([]);
  const [guides, setGuides] = useState<GuideItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function loadNearbyData() {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          lat: String(place.latitude),
          lng: String(place.longitude),
          city: place.city,
        });
        const [bizRes, guideRes] = await Promise.all([
          fetch(`/api/businesses?${params.toString()}`),
          fetch(`/api/guides?${params.toString()}`),
        ]);

        if (cancelled) return;

        if (bizRes.ok) {
          const bizData = (await bizRes.json()) as {
            accommodations?: BusinessItem[];
            shops?: BusinessItem[];
          };
          if (!cancelled) {
            setAccommodations(bizData.accommodations ?? []);
            setShops(bizData.shops ?? []);
          }
        }

        if (guideRes.ok) {
          const guideData = (await guideRes.json()) as {
            guides?: GuideItem[];
          };
          if (!cancelled) {
            setGuides(guideData.guides ?? []);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadNearbyData();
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

        {/* Right: Glass dialog box with switchable Accommodations, Shops & Guides */}
        <section
          aria-label="Accommodations, Shops, and Guides"
          className="flex h-[46dvh] w-full flex-col rounded-3xl border border-white/20 bg-black/45 p-5 shadow-2xl backdrop-blur-xl sm:p-6 lg:h-[74dvh] lg:w-1/2"
        >
          {/* Switchable Tabs: no background or borders; selected enlarges and slides left */}
          <div
            role="tablist"
            aria-label="Place categories"
            className="relative h-14 w-full select-none overflow-hidden"
          >
            {(
              [
                { id: "accommodation", label: "Accommodations", Icon: BedDouble },
                { id: "shop", label: "Shops", Icon: ShoppingBag },
                { id: "guide", label: "Guides", Icon: UserCheck },
              ] as const
            ).map(({ id, label, Icon }) => {
              const isSelected = activeTab === id;
              const unselectedTabs = (
                ["accommodation", "shop", "guide"] as const
              ).filter((t) => t !== activeTab);
              const unselectedIndex = unselectedTabs.indexOf(id);
              const rightmostTab = unselectedTabs[1];
              const rightmostOffset = rightmostTab === "shop" ? 70 : 74;

              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(id)}
                  style={{
                    left: isSelected
                      ? "0%"
                      : unselectedIndex === 1
                      ? "100%"
                      : `calc(100% - ${rightmostOffset}px)`,
                    transform: isSelected
                      ? "translateX(0%) translateY(-50%)"
                      : "translateX(-100%) translateY(-50%)",
                    fontSize: isSelected
                      ? "clamp(1.1rem, 2.2vw, 1.35rem)"
                      : "0.8rem",
                    transition:
                      "left 700ms cubic-bezier(0.22, 1, 0.36, 1), transform 700ms cubic-bezier(0.22, 1, 0.36, 1), font-size 700ms cubic-bezier(0.22, 1, 0.36, 1), color 400ms ease",
                  }}
                  className={`absolute top-1/2 inline-flex cursor-pointer items-center gap-2 whitespace-nowrap motion-reduce:transition-none ${
                    isSelected
                      ? "font-bold text-[#f5f5f4]"
                      : "font-medium text-[#a8a29e] hover:text-[#f5f5f4]"
                  }`}
                >
                  <Icon className="h-[1em] w-[1em] shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable list */}
          <div className="mt-4 flex-1 overflow-y-auto pr-1">
            {activeTab === "guide" && (
              <p className="mb-3 text-xs font-medium tracking-wide text-[#d6d3d1]">
                Call and book your guide
              </p>
            )}

            {loading ? (
              <p className="py-8 text-center text-xs text-[#d6d3d1]">
                Loading nearby{" "}
                {activeTab === "accommodation"
                  ? "accommodations"
                  : activeTab === "shop"
                  ? "shops"
                  : "guides"}
                ...
              </p>
            ) : activeTab === "guide" ? (
              guides.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#a8a29e]">
                  No guides listed near {place.name} yet.
                </p>
              ) : (
                <ul className="space-y-3">
                  {guides.map((guide) => (
                    <li
                      key={guide.id}
                      className="rounded-2xl border border-white/15 bg-white/[0.04] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-semibold text-[#f5f5f4]">
                          {guide.name}
                        </h2>
                        {guide.phone && (
                          <a
                            href={`tel:${guide.phone}`}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#93c5fd] hover:underline"
                          >
                            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{guide.phone}</span>
                          </a>
                        )}
                      </div>
                      {(guide.city ||
                        guide.country ||
                        guide.distanceKm !== undefined) && (
                        <p className="mt-0.5 text-xs text-[#d6d3d1]">
                          {[
                            guide.city,
                            guide.country,
                            guide.distanceKm !== undefined
                              ? `${guide.distanceKm} km away`
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                      <p className="mt-2 text-xs leading-relaxed text-[#e7e5e4]">
                        {guide.description}
                      </p>
                    </li>
                  ))}
                </ul>
              )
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

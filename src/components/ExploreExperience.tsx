"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Country, State } from "country-state-city";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
} from "lucide-react";
import GoogleEarthGlobe, { type GlobeTargetView } from "./GoogleEarthGlobe";
import { CURATED_PLACES, type PlaceItem } from "@/data/places";

export default function ExploreExperience() {
  // Start full-screen briefly on mount, then animate Globe to left + floating form on right
  const [isFormOpen, setIsFormOpen] = useState(false);

  const [countryCode, setCountryCode] = useState("");
  const [stateCode, setStateCode] = useState("");

  const [places, setPlaces] = useState<PlaceItem[]>(() =>
    CURATED_PLACES.filter((p) => p.category === "tourist_place")
  );
  const [hasSearched, setHasSearched] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<PlaceItem | null>(null);
  const [targetView, setTargetView] = useState<GlobeTargetView | null>(null);
  const [is3D, setIs3D] = useState(true);
  const [zoomStepRequest, setZoomStepRequest] = useState<{
    dir: 1 | -1;
    ts: number;
  } | null>(null);

  const allCountries = useMemo(() => Country.getAllCountries(), []);
  const statesForCountry = useMemo(
    () => (countryCode ? State.getStatesOfCountry(countryCode) : []),
    [countryCode]
  );

  useEffect(() => {
    const requestedPlaceId = new URLSearchParams(window.location.search).get(
      "placeId"
    );

    if (requestedPlaceId) {
      Promise.all([
        fetch("/api/places").then((res) => (res.ok ? res.json() : null)),
        fetch(`/api/places/${encodeURIComponent(requestedPlaceId)}`).then((res) =>
          res.ok ? res.json() : null
        ),
      ])
        .then(
          ([allData, singleData]: [
            { places?: PlaceItem[] } | null,
            { place?: PlaceItem } | null
          ]) => {
            const allPlaces = allData?.places ?? [];
            const singlePlace = singleData?.place ?? null;
            const match =
              allPlaces.find((p) => p.id === requestedPlaceId) ??
              (singlePlace
                ? allPlaces.find(
                    (p) =>
                      p.name.toLowerCase() === singlePlace.name.toLowerCase() &&
                      p.city.toLowerCase() === singlePlace.city.toLowerCase()
                  ) ?? singlePlace
                : null);

            if (match) {
              const list = allPlaces.some((p) => p.id === match.id)
                ? allPlaces
                : [match, ...allPlaces];
              setPlaces(list);
              setHasSearched(true);
              setIsFormOpen(false);
              setSelectedPlace(match);
              setTargetView({
                lat: match.latitude,
                lng: match.longitude,
                zoom: "place",
                timestamp: Date.now(),
              });
            } else {
              setIsFormOpen(true);
            }
          }
        )
        .catch(() => {
          setIsFormOpen(true);
        });
      return;
    }

    const timer = window.setTimeout(() => {
      setIsFormOpen(true);
    }, 60);

    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  const handleCountryChange = (newCode: string) => {
    setCountryCode(newCode);
    setStateCode("");
  };

  const handleExploreSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setHasSearched(true);
    setSelectedPlace(null);

    const selectedCountry = allCountries.find((c) => c.isoCode === countryCode);
    const selectedState = statesForCountry.find((s) => s.isoCode === stateCode);

    try {
      const params = new URLSearchParams();
      if (selectedCountry) {
        params.set("country", selectedCountry.name);
        params.set("countryCode", selectedCountry.isoCode);
      }
      if (selectedState) {
        params.set("state", selectedState.name);
      }

      const res = await fetch(`/api/places?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as { places: PlaceItem[] };
        setPlaces(data.places);
      }
    } finally {
      setIsLoading(false);
    }

    if (selectedState?.latitude && selectedState?.longitude) {
      setTargetView({
        lat: Number(selectedState.latitude),
        lng: Number(selectedState.longitude),
        zoom: "state",
        timestamp: Date.now(),
      });
    } else if (selectedCountry?.latitude && selectedCountry?.longitude) {
      setTargetView({
        lat: Number(selectedCountry.latitude),
        lng: Number(selectedCountry.longitude),
        zoom: "country",
        timestamp: Date.now(),
      });
    } else {
      setTargetView({
        lat: 18,
        lng: 15,
        zoom: "global",
        timestamp: Date.now(),
      });
    }
  };

  const handleZoomToPlace = useCallback((place: PlaceItem) => {
    setSelectedPlace(place);
    setTargetView({
      lat: place.latitude,
      lng: place.longitude,
      zoom: "place",
      timestamp: Date.now(),
    });
  }, []);

  const handleResetGlobeView = useCallback(() => {
    setSelectedPlace(null);
    const selectedState = statesForCountry.find((s) => s.isoCode === stateCode);
    const selectedCountry = allCountries.find((c) => c.isoCode === countryCode);

    if (selectedState?.latitude && selectedState?.longitude) {
      setTargetView({
        lat: Number(selectedState.latitude),
        lng: Number(selectedState.longitude),
        zoom: "state",
        timestamp: Date.now(),
      });
    } else if (selectedCountry?.latitude && selectedCountry?.longitude) {
      setTargetView({
        lat: Number(selectedCountry.latitude),
        lng: Number(selectedCountry.longitude),
        zoom: "country",
        timestamp: Date.now(),
      });
    } else {
      setTargetView({
        lat: 18,
        lng: 15,
        zoom: "global",
        timestamp: Date.now(),
      });
    }
  }, [allCountries, countryCode, stateCode, statesForCountry]);

  return (
    <div className="relative flex h-dvh w-full overflow-hidden bg-black text-[#f5f5f4]">
      {/* Full-screen Unified 3D Google Earth Globe */}
      <div className="relative h-full w-full">
        <GoogleEarthGlobe
          places={places}
          targetView={targetView}
          selectedPlace={selectedPlace}
          onSelectPlace={handleZoomToPlace}
          isFormOpen={isFormOpen}
          is3D={is3D}
          zoomStepRequest={zoomStepRequest}
        />

        {/* Top-left Home link, 3D/2D circle, Zoom Out, + and - circles */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-between gap-2 p-4">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="pointer-events-auto inline-flex h-11 items-center gap-2 px-2 py-2 text-xs font-semibold text-[#f5f5f4] transition-opacity hover:opacity-80"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Home</span>
            </Link>

            <button
              type="button"
              onClick={() => setIs3D((prev) => !prev)}
              aria-label={is3D ? "Switch to 2D view" : "Switch to 3D view"}
              className="pointer-events-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center text-xs font-bold text-[#f5f5f4] transition-opacity hover:opacity-75"
            >
              {is3D ? "3D" : "2D"}
            </button>

            {selectedPlace && (
              <button
                type="button"
                onClick={handleResetGlobeView}
                className="pointer-events-auto inline-flex h-11 cursor-pointer items-center gap-2 px-2 py-2 text-xs font-semibold text-[#f5f5f4] transition-opacity hover:opacity-75"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Zoom Out</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setZoomStepRequest({ dir: 1, ts: Date.now() })}
              aria-label="Zoom in"
              className="pointer-events-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center text-[#f5f5f4] transition-opacity hover:opacity-75"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setZoomStepRequest({ dir: -1, ts: Date.now() })}
              aria-label="Zoom out"
              className="pointer-events-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center text-[#f5f5f4] transition-opacity hover:opacity-75"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Right-edge arrow to slide floating form back in when hidden */}
      {!isFormOpen && (
        <button
          type="button"
          onClick={() => setIsFormOpen(true)}
          aria-label="Show explore filter form"
          aria-expanded="false"
          className="maps-panel fixed right-0 top-1/2 z-30 flex h-14 w-9 -translate-y-1/2 items-center justify-center rounded-l-2xl border-r-0 text-[#f5f5f4] shadow-2xl transition-colors hover:bg-[rgba(28,32,38,0.92)]"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
      )}

      {/* Right: Floating Transparent Window */}
      <aside
        aria-label="Explore destinations"
        aria-hidden={!isFormOpen}
        className={`pointer-events-none fixed inset-y-0 right-0 z-20 flex w-full items-center justify-center p-4 transition-transform duration-500 ease-out sm:p-6 lg:w-1/2 ${
          isFormOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="pointer-events-auto relative flex max-h-[88dvh] w-full max-w-md flex-col rounded-3xl border border-white/20 bg-black/45 p-6 shadow-2xl backdrop-blur-xl sm:p-7">
          <div className="mb-4 flex justify-end">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              aria-label="Hide form and enlarge globe"
              aria-expanded={isFormOpen}
              className="inline-flex min-h-9 items-center gap-1 px-1.5 py-1 text-xs font-medium text-[#d6d3d1] transition-colors hover:text-[#f5f5f4]"
            >
              <span>Hide</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <search>
            <form onSubmit={handleExploreSubmit} className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="explore-country"
                  className="text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]"
                >
                  Country
                </label>
                <select
                  id="explore-country"
                  name="country"
                  value={countryCode}
                  onChange={(e) => handleCountryChange(e.target.value)}
                  className="min-h-11 rounded-xl border border-white/20 bg-black/60 px-3.5 py-2.5 text-sm text-[#f5f5f4]"
                >
                  <option value="">All Countries</option>
                  {allCountries.map((c) => (
                    <option key={c.isoCode} value={c.isoCode}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="explore-state"
                  className="text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]"
                >
                  State
                </label>
                <select
                  id="explore-state"
                  name="state"
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
                  disabled={!countryCode || statesForCountry.length === 0}
                  className="min-h-11 rounded-xl border border-white/20 bg-black/60 px-3.5 py-2.5 text-sm text-[#f5f5f4] disabled:opacity-50"
                >
                  <option value="">
                    {countryCode
                      ? statesForCountry.length > 0
                        ? "All States"
                        : "No states listed"
                      : "Select a country first"}
                  </option>
                  {statesForCountry.map((s) => (
                    <option key={s.isoCode} value={s.isoCode}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="maps-btn-primary inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold shadow-md disabled:opacity-60"
                >
                  <Compass className="h-4 w-4" aria-hidden="true" />
                  <span>{isLoading ? "Exploring..." : "Explore"}</span>
                </button>
              </div>
            </form>
          </search>

          {/* All Places Displayed Below */}
          {hasSearched && (
            <div
              className="mt-4 flex-1 overflow-y-auto border-t border-white/15 pt-3 pr-1"
              aria-live="polite"
            >
              <p className="mb-2 text-xs font-semibold text-[#d6d3d1]">
                {places.length} {places.length === 1 ? "Place" : "Places"} Available
              </p>

              {places.length === 0 ? (
                <p className="py-3 text-xs text-[#d6d3d1]">
                  No places found for this selection.
                </p>
              ) : (
                <ul className="space-y-2">
                  {places.map((place) => {
                    const isSelected = selectedPlace?.id === place.id;
                    return (
                      <li key={place.id}>
                        <button
                          type="button"
                          onClick={() => handleZoomToPlace(place)}
                          className={`flex w-full cursor-pointer items-start justify-between gap-2 rounded-2xl border p-3 text-left transition-colors ${
                            isSelected
                              ? "border-[#1a73e8] bg-[#1a73e8]/20"
                              : "border-white/15 bg-white/[0.04] hover:bg-white/[0.1]"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-[#f5f5f4]">
                              {place.name}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[#d6d3d1]">
                              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>
                                {place.city}
                                {place.state ? `, ${place.state}` : ""},{" "}
                                {place.country}
                              </span>
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

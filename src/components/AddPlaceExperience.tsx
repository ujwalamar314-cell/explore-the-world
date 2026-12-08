"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  LocateFixed,
  Minus,
  Navigation,
  Pencil,
  Plus,
  RotateCcw,
} from "lucide-react";
import GoogleEarthGlobe, { type GlobeTargetView } from "./GoogleEarthGlobe";
import type { PlaceItem } from "@/data/places";

interface AddPlaceExperienceProps {
  onBack: () => void;
}

type Phase = "location" | "details" | "saved";
type LocationSubView = "input" | "exists";

export default function AddPlaceExperience({ onBack }: AddPlaceExperienceProps) {
  const [isGlobeShifted, setIsGlobeShifted] = useState(false);

  const [phase, setPhase] = useState<Phase>("location");
  const [locationSubView, setLocationSubView] = useState<LocationSubView>("input");

  // Transition states for smooth directional slide + fade animations
  const [locationBoxAnim, setLocationBoxAnim] = useState<
    "visible" | "exiting-left" | "entering-from-left"
  >("visible");
  const [detailsBoxAnim, setDetailsBoxAnim] = useState<
    "visible" | "exiting-right" | "entering"
  >("visible");

  const [locationInput, setLocationInput] = useState("");
  const [resolvedCoords, setResolvedCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [existingPlaceName, setExistingPlaceName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  const [placeName, setPlaceName] = useState("");
  const [description, setDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [savedPlace, setSavedPlace] = useState<PlaceItem | null>(null);

  const [targetView, setTargetView] = useState<GlobeTargetView | null>(null);
  const [previewPlaces, setPreviewPlaces] = useState<PlaceItem[]>([]);
  const [is3D, setIs3D] = useState(true);
  const [zoomStepRequest, setZoomStepRequest] = useState<{
    dir: 1 | -1;
    ts: number;
  } | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setIsGlobeShifted(true), 40);
    return () => window.clearTimeout(t);
  }, []);

  const checkAndNavigate = async (rawLocation: string) => {
    setErrorMsg(null);
    setIsChecking(true);

    try {
      const res = await fetch("/api/places/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: rawLocation }),
      });

      const data = (await res.json()) as {
        ok: boolean;
        lat?: number;
        lng?: number;
        exists?: boolean;
        existingPlace?: { id: string; name: string; city: string; country: string };
        error?: string;
      };

      if (!res.ok || !data.ok || data.lat === undefined || data.lng === undefined) {
        setErrorMsg(data.error ?? "Could not find that location.");
        return;
      }

      const { lat, lng } = data;
      setResolvedCoords({ lat, lng });

      // Point & zoom the globe on the left to this exact coordinate
      setTargetView({
        lat,
        lng,
        zoom: "place",
        timestamp: Date.now(),
      });

      setPreviewPlaces([
        {
          id: data.existingPlace?.id ?? "draft-pin",
          name: data.existingPlace?.name ?? "Selected Location",
          category: "tourist_place",
          country: data.existingPlace?.country ?? "",
          countryCode: "",
          state: "",
          city: data.existingPlace?.city ?? "",
          latitude: lat,
          longitude: lng,
          description: "",
          rating: 5,
        },
      ]);

      if (data.exists) {
        setExistingPlaceName(data.existingPlace?.name ?? null);
        setPhase("location");
        // Slide contents left, bring "This location already exists" from right to center
        setLocationSubView("exists");
      } else {
        setExistingPlaceName(null);
        // Slide the whole location dialog box left with fade-out, then disappear completely
        if (phase === "location") {
          setLocationBoxAnim("exiting-left");
          window.setTimeout(() => {
            setPhase("details");
            setDetailsBoxAnim("entering");
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                setDetailsBoxAnim("visible");
              });
            });
          }, 320);
        }
      }
    } catch {
      setErrorMsg("Network error while checking location. Please try again.");
    } finally {
      setIsChecking(false);
    }
  };

  const handleNavigate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await checkAndNavigate(locationInput);
  };

  const handleUseCurrentLocation = () => {
    setErrorMsg(null);
    if (!("geolocation" in navigator)) {
      setErrorMsg("Geolocation is not supported by your browser.");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const formatted = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
        setLocationInput(formatted);
        setIsLocating(false);
        void checkAndNavigate(formatted);
      },
      (err) => {
        setIsLocating(false);
        setErrorMsg(err.message || "Could not get your current location.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handlePinMoved = (newLat: number, newLng: number) => {
    const formatted = `${newLat.toFixed(6)}, ${newLng.toFixed(6)}`;
    setLocationInput(formatted);
    void checkAndNavigate(formatted);
  };

  const handleEditLocation = () => {
    setErrorMsg(null);
    // Slide both dialog boxes right while fading out
    setDetailsBoxAnim("exiting-right");
    window.setTimeout(() => {
      setLocationSubView("input");
      setLocationBoxAnim("entering-from-left");
      setPhase("location");
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setLocationBoxAnim("visible");
        });
      });
    }, 320);
  };

  const handleAddPlaceSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!resolvedCoords) return;

    setErrorMsg(null);
    setIsSaving(true);

    try {
      const res = await fetch("/api/places", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: placeName,
          description,
          latitude: resolvedCoords.lat,
          longitude: resolvedCoords.lng,
        }),
      });

      const data = (await res.json()) as {
        ok: boolean;
        place?: PlaceItem;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.place) {
        setErrorMsg(data.error ?? "Could not add place.");
        return;
      }

      setSavedPlace(data.place);
      setPreviewPlaces([data.place]);
      setPhase("saved");
    } catch {
      setErrorMsg("Network error while saving place.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddAnother = () => {
    setLocationInput("");
    setResolvedCoords(null);
    setPlaceName("");
    setDescription("");
    setSavedPlace(null);
    setPreviewPlaces([]);
    setLocationSubView("input");
    setLocationBoxAnim("entering-from-left");
    setPhase("location");
    setTargetView({ lat: 18, lng: 15, zoom: "global", timestamp: Date.now() });
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setLocationBoxAnim("visible");
      });
    });
  };

  return (
    <div className="relative flex h-dvh w-full overflow-hidden bg-black text-[#f5f5f4]">
      {/* Full-screen 3D Google Earth Globe shifted to the left */}
      <div className="relative h-full w-full">
        <GoogleEarthGlobe
          places={resolvedCoords ? [] : previewPlaces}
          targetView={targetView}
          selectedPlace={null}
          onSelectPlace={() => {}}
          isFormOpen={isGlobeShifted}
          is3D={is3D}
          zoomStepRequest={zoomStepRequest}
          draggableCoords={phase === "saved" ? null : resolvedCoords}
          onDraggablePinMoved={handlePinMoved}
        />

        {/* Top-left borderless Back button + symmetrical 3D/2D, Zoom Out, + and - controls */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-center gap-2 p-4">
          <button
            type="button"
            onClick={onBack}
            className="pointer-events-auto inline-flex h-11 cursor-pointer items-center gap-2 px-2 py-2 text-xs font-semibold text-[#f5f5f4] transition-opacity hover:opacity-80"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={() => setIs3D((prev) => !prev)}
            aria-label={is3D ? "Switch to 2D view" : "Switch to 3D view"}
            className="maps-panel pointer-events-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-xs font-bold text-[#f5f5f4] shadow-lg transition-colors hover:bg-[rgba(28,32,38,0.9)]"
          >
            {is3D ? "3D" : "2D"}
          </button>

          {resolvedCoords && (
            <button
              type="button"
              onClick={() =>
                setTargetView({
                  lat: 18,
                  lng: 15,
                  zoom: "global",
                  timestamp: Date.now(),
                })
              }
              className="maps-panel pointer-events-auto inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[#f5f5f4] shadow-lg transition-colors hover:bg-[rgba(28,32,38,0.9)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Zoom Out</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setZoomStepRequest({ dir: 1, ts: Date.now() })}
            aria-label="Zoom in"
            className="maps-panel pointer-events-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[#f5f5f4] shadow-lg transition-colors hover:bg-[rgba(28,32,38,0.9)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setZoomStepRequest({ dir: -1, ts: Date.now() })}
            aria-label="Zoom out"
            className="maps-panel pointer-events-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[#f5f5f4] shadow-lg transition-colors hover:bg-[rgba(28,32,38,0.9)]"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Right-side floating transparent glass container */}
      <aside
        aria-label="Add a tourist place"
        className="pointer-events-none fixed inset-y-0 right-0 z-20 flex w-full items-center justify-center p-4 sm:p-6 lg:w-1/2"
      >
        {/* Phase 1: Location Input Dialog Box (same glass style as Explore) */}
        {phase === "location" && (
          <div
            className={`pointer-events-auto relative w-full max-w-md overflow-hidden rounded-3xl border border-white/20 bg-black/45 p-6 shadow-2xl backdrop-blur-xl transition-all duration-300 ease-out sm:p-7 ${
              locationBoxAnim === "visible"
                ? "translate-x-0 opacity-100"
                : locationBoxAnim === "exiting-left"
                  ? "-translate-x-14 opacity-0"
                  : "-translate-x-14 opacity-0"
            }`}
          >
            {/* Sliding inner container for Input <-> "This location already exists" */}
            <div className="relative min-h-[140px]">
              {/* Input View */}
              <div
                className={`transition-all duration-300 ease-out ${
                  locationSubView === "input"
                    ? "translate-x-0 opacity-100"
                    : "pointer-events-none absolute inset-0 -translate-x-full opacity-0"
                }`}
              >
                <form onSubmit={handleNavigate} className="space-y-4">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="add-place-location"
                      className="text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]"
                    >
                      Location
                    </label>
                    <input
                      id="add-place-location"
                      name="location"
                      type="text"
                      value={locationInput}
                      onChange={(e) => setLocationInput(e.target.value)}
                      placeholder="Enter location"
                      required
                      className="min-h-11 rounded-xl border border-white/20 bg-black/60 px-3.5 py-2.5 text-sm text-[#f5f5f4] placeholder:text-[#a8a29e]"
                    />
                  </div>

                  {errorMsg && (
                    <p role="alert" className="text-xs text-[#fca5a5]">
                      {errorMsg}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      disabled={isLocating || isChecking}
                      className="maps-btn-secondary inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold disabled:opacity-60"
                    >
                      <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isLocating ? "Locating..." : "Current Location"}
                      </span>
                    </button>

                    <button
                      type="submit"
                      disabled={isChecking || isLocating}
                      className="maps-btn-primary inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold shadow-md disabled:opacity-60"
                    >
                      <Navigation className="h-4 w-4" aria-hidden="true" />
                      <span>{isChecking ? "Navigating..." : "Navigate"}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Exists Message View (slides in from right to center) */}
              <div
                className={`flex flex-col items-center justify-center text-center transition-all duration-300 ease-out ${
                  locationSubView === "exists"
                    ? "translate-x-0 opacity-100 py-4"
                    : "pointer-events-none absolute inset-0 translate-x-full opacity-0"
                }`}
              >
                <p className="text-base font-semibold text-[#f5f5f4]">
                  This location already exists
                </p>
                {existingPlaceName && (
                  <p className="mt-1 text-xs text-[#d6d3d1]">
                    Matched: {existingPlaceName}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => setLocationSubView("input")}
                  className="maps-btn-secondary mt-5 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Phase 2: Location header + Edit + Two separate dialog boxes + Add Place button */}
        {phase === "details" && resolvedCoords && (
          <form
            onSubmit={handleAddPlaceSubmit}
            className={`pointer-events-auto flex w-full max-w-md flex-col gap-3.5 transition-all duration-300 ease-out ${
              detailsBoxAnim === "visible"
                ? "translate-x-0 opacity-100"
                : detailsBoxAnim === "exiting-right"
                  ? "translate-x-14 opacity-0"
                  : "translate-x-10 opacity-0"
            }`}
          >
            {/* Entered location on top with Edit option */}
            <div className="flex items-center justify-between gap-3 rounded-full border border-white/20 bg-black/45 px-4 py-2.5 shadow-xl backdrop-blur-xl">
              <span className="truncate text-xs font-medium text-[#e7e5e4]">
                {resolvedCoords.lat.toFixed(5)}, {resolvedCoords.lng.toFixed(5)}
              </span>
              <button
                type="button"
                onClick={handleEditLocation}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#93c5fd] transition-opacity hover:opacity-80"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit</span>
              </button>
            </div>

            {/* Dialog Box 1: Place Name */}
            <div className="rounded-3xl border border-white/20 bg-black/45 p-5 shadow-2xl backdrop-blur-xl">
              <label
                htmlFor="add-place-name"
                className="block text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]"
              >
                Place Name
              </label>
              <input
                id="add-place-name"
                name="name"
                type="text"
                value={placeName}
                onChange={(e) => setPlaceName(e.target.value)}
                placeholder="Enter place name"
                required
                className="mt-2 min-h-11 w-full rounded-xl border border-white/20 bg-black/60 px-3.5 py-2.5 text-sm text-[#f5f5f4] placeholder:text-[#a8a29e]"
              />
            </div>

            {/* Dialog Box 2: Small Description */}
            <div className="rounded-3xl border border-white/20 bg-black/45 p-5 shadow-2xl backdrop-blur-xl">
              <label
                htmlFor="add-place-description"
                className="block text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]"
              >
                Small Description
              </label>
              <textarea
                id="add-place-description"
                name="description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Enter a small description of this place"
                required
                className="mt-2 w-full resize-y rounded-xl border border-white/20 bg-black/60 px-3.5 py-2.5 text-sm text-[#f5f5f4] placeholder:text-[#a8a29e]"
              />
            </div>

            {errorMsg && (
              <p role="alert" className="px-2 text-xs text-[#fca5a5]">
                {errorMsg}
              </p>
            )}

            {/* Add Place button below the two dialog boxes */}
            <button
              type="submit"
              disabled={isSaving}
              className="maps-btn-primary inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold shadow-lg disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{isSaving ? "Adding Place..." : "Add Place"}</span>
            </button>
          </form>
        )}

        {/* Phase 3: Saved Globally Confirmation */}
        {phase === "saved" && savedPlace && (
          <div className="pointer-events-auto w-full max-w-md rounded-3xl border border-white/20 bg-black/45 p-6 text-center shadow-2xl backdrop-blur-xl sm:p-7">
            <CheckCircle2
              className="mx-auto h-10 w-10 text-[#93c5fd]"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-lg font-bold text-[#f5f5f4]">
              {savedPlace.name} Added Globally
            </h2>
            <p className="mt-1 text-xs text-[#d6d3d1]">
              {savedPlace.city}, {savedPlace.country}
            </p>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={handleAddAnother}
                className="maps-btn-secondary inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Another</span>
              </button>

              <Link
                href="/explore"
                className="maps-btn-primary inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold"
              >
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Explore</span>
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

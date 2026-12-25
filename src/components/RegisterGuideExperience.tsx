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
  Phone,
  Plus,
  RotateCcw,
} from "lucide-react";
import GoogleEarthGlobe, { type GlobeTargetView } from "./GoogleEarthGlobe";
import type { PlaceItem } from "@/data/places";
import type { UserEntry } from "@/lib/userPlacesStore";

interface RegisterGuideExperienceProps {
  onBack: () => void;
}

type Phase = "location" | "details" | "saved";

export default function RegisterGuideExperience({
  onBack,
}: RegisterGuideExperienceProps) {
  const [isGlobeShifted, setIsGlobeShifted] = useState(false);

  const [phase, setPhase] = useState<Phase>("location");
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  const [guideName, setGuideName] = useState("");
  const [phone, setPhone] = useState("");
  const [description, setDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [savedGuide, setSavedGuide] = useState<UserEntry | null>(null);

  const [targetView, setTargetView] = useState<GlobeTargetView | null>(null);
  const [previewPlaces] = useState<PlaceItem[]>([]);
  const [is3D, setIs3D] = useState(true);
  const [zoomStepRequest, setZoomStepRequest] = useState<{
    dir: 1 | -1;
    ts: number;
  } | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setIsGlobeShifted(true), 40);
    return () => window.clearTimeout(t);
  }, []);

  const resolveAndNavigate = async (rawLocation: string) => {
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
        error?: string;
      };

      if (!res.ok || !data.ok || data.lat === undefined || data.lng === undefined) {
        setErrorMsg(data.error ?? "Could not find that location.");
        return;
      }

      const { lat, lng } = data;
      setResolvedCoords({ lat, lng });

      setTargetView({
        lat,
        lng,
        zoom: "place",
        timestamp: Date.now(),
      });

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
    } catch {
      setErrorMsg("Network error while resolving location.");
    } finally {
      setIsChecking(false);
    }
  };

  const handleNavigate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await resolveAndNavigate(locationInput);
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
        void resolveAndNavigate(formatted);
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
    void resolveAndNavigate(formatted);
  };

  const handleEditLocation = () => {
    setErrorMsg(null);
    setDetailsBoxAnim("exiting-right");
    window.setTimeout(() => {
      setLocationBoxAnim("entering-from-left");
      setPhase("location");
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setLocationBoxAnim("visible");
        });
      });
    }, 320);
  };

  const handleRegisterSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!resolvedCoords) return;

    setErrorMsg(null);
    setIsSaving(true);

    try {
      const res = await fetch("/api/guides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: guideName,
          phone,
          description,
          latitude: resolvedCoords.lat,
          longitude: resolvedCoords.lng,
        }),
      });

      const data = (await res.json()) as {
        ok: boolean;
        guide?: UserEntry;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.guide) {
        setErrorMsg(data.error ?? "Failed to register guide.");
        return;
      }

      setSavedGuide(data.guide);
      setPhase("saved");
    } catch {
      setErrorMsg("Network error while registering guide.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="relative flex h-dvh w-full overflow-hidden bg-black text-[#f5f5f4]">
      {/* Full-screen 3D Google Earth Globe shifted to the left */}
      <div className="relative h-full w-full">
        <GoogleEarthGlobe
          places={previewPlaces}
          targetView={targetView}
          selectedPlace={null}
          onSelectPlace={() => {}}
          isFormOpen={isGlobeShifted}
          is3D={is3D}
          zoomStepRequest={zoomStepRequest}
          draggableCoords={phase === "saved" ? null : resolvedCoords}
          onDraggablePinMoved={handlePinMoved}
        />

        {/* Top-left borderless Back + symmetrical 3D/2D, Zoom Out, + and - */}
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
            className="pointer-events-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center text-xs font-bold text-[#f5f5f4] transition-opacity hover:opacity-75"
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

      {/* Right-side floating transparent glass container */}
      <aside
        aria-label="Register as a guide"
        className="pointer-events-none fixed inset-y-0 right-0 z-20 flex w-full items-center justify-center p-4 sm:p-6 lg:w-1/2"
      >
        {/* Phase 1: Guide Location Input */}
        {phase === "location" && (
          <div
            className={`pointer-events-auto relative w-full max-w-md overflow-hidden rounded-3xl border border-white/20 bg-black/45 p-6 shadow-2xl backdrop-blur-xl transition-all duration-300 ease-out sm:p-7 ${
              locationBoxAnim === "visible"
                ? "translate-x-0 opacity-100"
                : "-translate-x-14 opacity-0"
            }`}
          >
            <form onSubmit={handleNavigate} className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="guide-location"
                  className="text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]"
                >
                  Guide Service Location
                </label>
                <input
                  id="guide-location"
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
                  <span>{isLocating ? "Locating..." : "Current Location"}</span>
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
        )}

        {/* Phase 2: Guide Name, Phone Number, Description */}
        {phase === "details" && resolvedCoords && (
          <form
            onSubmit={handleRegisterSubmit}
            className={`pointer-events-auto flex w-full max-w-md flex-col gap-3.5 transition-all duration-300 ease-out ${
              detailsBoxAnim === "visible"
                ? "translate-x-0 opacity-100"
                : detailsBoxAnim === "entering"
                ? "translate-x-10 opacity-0"
                : "translate-x-16 opacity-0"
            }`}
          >
            {/* Location summary + Edit */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/20 bg-black/50 px-4 py-3 backdrop-blur-xl">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#a8a29e]">
                  Guide Location
                </p>
                <p className="truncate text-xs font-medium text-[#f5f5f4]">
                  {resolvedCoords.lat.toFixed(5)}, {resolvedCoords.lng.toFixed(5)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleEditLocation}
                className="maps-btn-secondary inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit</span>
              </button>
            </div>

            <div className="space-y-3 rounded-3xl border border-white/20 bg-black/45 p-5 shadow-2xl backdrop-blur-xl">
              <div>
                <label
                  htmlFor="guide-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]"
                >
                  Guide Name
                </label>
                <input
                  id="guide-name"
                  name="name"
                  type="text"
                  value={guideName}
                  onChange={(e) => setGuideName(e.target.value)}
                  placeholder="Enter your name"
                  required
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-white/20 bg-black/60 px-3.5 py-2 text-sm text-[#f5f5f4] placeholder:text-[#a8a29e]"
                />
              </div>

              <div>
                <label
                  htmlFor="guide-phone"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]"
                >
                  Phone Number
                </label>
                <div className="relative mt-1.5">
                  <Phone
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a8a29e]"
                    aria-hidden="true"
                  />
                  <input
                    id="guide-phone"
                    name="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +91 98765 43210"
                    required
                    className="min-h-11 w-full rounded-xl border border-white/20 bg-black/60 py-2 pl-10 pr-3.5 text-sm text-[#f5f5f4] placeholder:text-[#a8a29e]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="guide-desc"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]"
                >
                  Small Description
                </label>
                <textarea
                  id="guide-desc"
                  name="description"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Languages spoken, heritage trails, or specialty"
                  required
                  className="mt-1.5 w-full resize-y rounded-xl border border-white/20 bg-black/60 px-3.5 py-2 text-sm text-[#f5f5f4] placeholder:text-[#a8a29e]"
                />
              </div>
            </div>

            {errorMsg && (
              <p role="alert" className="text-center text-xs text-[#fca5a5]">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={isSaving}
              className="maps-btn-primary inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold shadow-lg disabled:opacity-60"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>{isSaving ? "Registering..." : "Register as a Guide"}</span>
            </button>
          </form>
        )}

        {/* Phase 3: Registered confirmation */}
        {phase === "saved" && savedGuide && (
          <div className="pointer-events-auto flex w-full max-w-md flex-col gap-3 rounded-3xl border border-white/20 bg-black/55 p-6 shadow-2xl backdrop-blur-xl">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 h-6 w-6 shrink-0 text-[#86efac]"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-base font-bold text-[#f5f5f4]">
                  {savedGuide.name}
                </h2>
                <p className="text-xs text-[#d6d3d1]">
                  {savedGuide.city}, {savedGuide.country} · {savedGuide.phone}
                </p>
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between gap-3">
              <Link
                href="/profile/guides"
                className="maps-btn-secondary inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full px-4 py-2 text-xs font-semibold"
              >
                Manage Guides
              </Link>
              <button
                type="button"
                onClick={onBack}
                className="maps-btn-primary inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full px-5 py-2 text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

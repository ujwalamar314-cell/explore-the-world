"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  Database,
  LocateFixed,
  Minus,
  Navigation,
  Pencil,
  Plus,
  RotateCcw,
} from "lucide-react";
import GoogleEarthGlobe, { type GlobeTargetView } from "./GoogleEarthGlobe";
import type { PlaceItem } from "@/data/places";
import type { UserEntry } from "@/lib/userPlacesStore";

interface AddBusinessExperienceProps {
  onBack: () => void;
}

type Phase = "location" | "details" | "saved";
type LocationSubView = "input" | "exists";

export default function AddBusinessExperience({
  onBack,
}: AddBusinessExperienceProps) {
  const [isGlobeShifted, setIsGlobeShifted] = useState(false);

  const [phase, setPhase] = useState<Phase>("location");
  const [locationSubView, setLocationSubView] =
    useState<LocationSubView>("input");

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
  const [existingBizName, setExistingBizName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState<"accommodation" | "shop">(
    "shop"
  );
  const [description, setDescription] = useState("");
  const [useCustomDb, setUseCustomDb] = useState(false);
  const [dbUrl, setDbUrl] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [savedBusiness, setSavedBusiness] = useState<UserEntry | null>(null);

  // Quick product addition after saving business
  const [productName, setProductName] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productDesc, setProductDesc] = useState("");
  const [productImageUrl, setProductImageUrl] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [productStatus, setProductStatus] = useState<string | null>(null);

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

  const checkAndNavigate = async (rawLocation: string) => {
    setErrorMsg(null);
    setIsChecking(true);

    try {
      const res = await fetch("/api/businesses/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: rawLocation }),
      });

      const data = (await res.json()) as {
        ok: boolean;
        lat?: number;
        lng?: number;
        exists?: boolean;
        existingBusiness?: {
          id: string;
          name: string;
          city: string;
          country: string;
        };
        error?: string;
      };

      if (!res.ok || !data.ok || data.lat === undefined || data.lng === undefined) {
        setErrorMsg(data.error ?? "Could not find that business location.");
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

      if (data.exists) {
        setExistingBizName(data.existingBusiness?.name ?? null);
        setPhase("location");
        setLocationSubView("exists");
      } else {
        setExistingBizName(null);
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
      setErrorMsg("Network error while checking business location.");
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

  const handleAddBusinessSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!resolvedCoords) return;

    setErrorMsg(null);
    setIsSaving(true);

    try {
      const res = await fetch("/api/businesses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: businessName,
          businessType,
          description,
          dbUrl: useCustomDb ? dbUrl : "",
          latitude: resolvedCoords.lat,
          longitude: resolvedCoords.lng,
        }),
      });

      const data = (await res.json()) as {
        ok: boolean;
        business?: UserEntry;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.business) {
        setErrorMsg(data.error ?? "Could not add business.");
        return;
      }

      setSavedBusiness(data.business);
      setPhase("saved");
    } catch {
      setErrorMsg("Network error while saving business.");
    } finally {
      setIsSaving(false);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProductStatus(null);
    setIsUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = (await res.json()) as {
        ok: boolean;
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.url) {
        setProductStatus(data.error ?? "Photo upload failed.");
        return;
      }
      setProductImageUrl(data.url);
    } catch {
      setProductStatus("Network error uploading photo.");
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleAddProduct = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!savedBusiness) return;
    setProductStatus(null);

    const res = await fetch("/api/businesses/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessId: savedBusiness.id,
        name: productName,
        price: Number(productPrice || 0),
        description: productDesc,
        imageUrl: productImageUrl ?? undefined,
      }),
    });

    const data = (await res.json()) as { ok: boolean; error?: string };
    if (!res.ok || !data.ok) {
      setProductStatus(data.error ?? "Could not add product.");
      return;
    }

    setProductName("");
    setProductPrice("");
    setProductDesc("");
    setProductImageUrl(null);
    setProductStatus("Product added.");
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
        aria-label="Add a business"
        className="pointer-events-none fixed inset-y-0 right-0 z-20 flex w-full items-center justify-center p-4 sm:p-6 lg:w-1/2"
      >
        {/* Phase 1: Business Location Input */}
        {phase === "location" && (
          <div
            className={`pointer-events-auto relative w-full max-w-md overflow-hidden rounded-3xl border border-white/20 bg-black/45 p-6 shadow-2xl backdrop-blur-xl transition-all duration-300 ease-out sm:p-7 ${
              locationBoxAnim === "visible"
                ? "translate-x-0 opacity-100"
                : "-translate-x-14 opacity-0"
            }`}
          >
            <div className="relative min-h-[140px]">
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
                      htmlFor="add-biz-location"
                      className="text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]"
                    >
                      Business Location
                    </label>
                    <input
                      id="add-biz-location"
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

              <div
                className={`flex flex-col items-center justify-center text-center transition-all duration-300 ease-out ${
                  locationSubView === "exists"
                    ? "translate-x-0 opacity-100 py-4"
                    : "pointer-events-none absolute inset-0 translate-x-full opacity-0"
                }`}
              >
                <p className="text-base font-semibold text-[#f5f5f4]">
                  This business location already exists
                </p>
                {existingBizName && (
                  <p className="mt-1 text-xs text-[#d6d3d1]">
                    Matched: {existingBizName}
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

        {/* Phase 2: Business Name + Description + Database URL */}
        {phase === "details" && resolvedCoords && (
          <form
            onSubmit={handleAddBusinessSubmit}
            className={`pointer-events-auto flex max-h-[88dvh] w-full max-w-md flex-col gap-3 overflow-y-auto pr-1 transition-all duration-300 ease-out ${
              detailsBoxAnim === "visible"
                ? "translate-x-0 opacity-100"
                : detailsBoxAnim === "exiting-right"
                  ? "translate-x-14 opacity-0"
                  : "translate-x-10 opacity-0"
            }`}
          >
            {/* Business location pill with Edit */}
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

            {/* Dialog Box 1: Business Name, Type & Description */}
            <div className="space-y-3 rounded-3xl border border-white/20 bg-black/45 p-5 shadow-2xl backdrop-blur-xl">
              <div>
                <label
                  htmlFor="add-biz-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]"
                >
                  Business Name
                </label>
                <input
                  id="add-biz-name"
                  name="name"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Enter business name"
                  required
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-white/20 bg-black/60 px-3.5 py-2 text-sm text-[#f5f5f4] placeholder:text-[#a8a29e]"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]">
                  Category
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "accommodation", label: "Accommodation" },
                      { id: "shop", label: "Shop" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBusinessType(opt.id)}
                      className={`min-h-10 cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        businessType === opt.id
                          ? "border-[#1a73e8] bg-[#1a73e8]/25 text-[#f5f5f4]"
                          : "border-white/15 bg-black/50 text-[#d6d3d1] hover:bg-white/[0.08]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="add-biz-desc"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]"
                >
                  Small Description
                </label>
                <textarea
                  id="add-biz-desc"
                  name="description"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your business or stay"
                  required
                  className="mt-1.5 w-full resize-y rounded-xl border border-white/20 bg-black/60 px-3.5 py-2 text-sm text-[#f5f5f4] placeholder:text-[#a8a29e]"
                />
              </div>
            </div>

            {/* Dialog Box 2: Optional MySQL / Neon Database URL */}
            <div className="rounded-3xl border border-white/20 bg-black/45 p-5 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]">
                  <Database className="h-3.5 w-3.5 text-[#93c5fd]" aria-hidden="true" />
                  <span>Database Storage</span>
                </span>
                <button
                  type="button"
                  onClick={() => setUseCustomDb((prev) => !prev)}
                  className="cursor-pointer text-xs font-semibold text-[#93c5fd] hover:opacity-80"
                >
                  {useCustomDb ? "Use platform DB" : "Use my own DB"}
                </button>
              </div>

              {useCustomDb ? (
                <div className="mt-2.5">
                  <input
                    id="add-biz-db"
                    name="dbUrl"
                    type="text"
                    value={dbUrl}
                    onChange={(e) => setDbUrl(e.target.value)}
                    placeholder="mysql://user:pass@host:3306/db"
                    required
                    aria-label="Custom MySQL or Neon database URL"
                    className="min-h-11 w-full rounded-xl border border-white/20 bg-black/60 px-3.5 py-2.5 text-sm text-[#f5f5f4] placeholder:text-[#a8a29e]"
                  />
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#d6d3d1]">
                  Using free platform storage (up to 25 products). Toggle{" "}
                  <span className="text-[#f5f5f4]">Use my own DB</span> if you have
                  your own MySQL / Neon URL.
                </p>
              )}
            </div>

            {errorMsg && (
              <p role="alert" className="px-2 text-xs text-[#fca5a5]">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={isSaving}
              className="maps-btn-primary inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold shadow-lg disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{isSaving ? "Adding Business..." : "Add Business"}</span>
            </button>
          </form>
        )}

        {/* Phase 3: Saved + Add Products to Business DB */}
        {phase === "saved" && savedBusiness && (
          <div className="pointer-events-auto max-h-[88dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl border border-white/20 bg-black/45 p-6 shadow-2xl backdrop-blur-xl sm:p-7">
            <div className="text-center">
              <CheckCircle2
                className="mx-auto h-9 w-9 text-[#93c5fd]"
                aria-hidden="true"
              />
              <h2 className="mt-2 text-lg font-bold text-[#f5f5f4]">
                {savedBusiness.name} Added
              </h2>
              <p className="mt-0.5 text-xs text-[#d6d3d1]">
                {savedBusiness.city}, {savedBusiness.country}
              </p>
            </div>

            <form
              onSubmit={handleAddProduct}
              className="space-y-3 border-t border-white/15 pt-4"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]">
                Add Product / Room
              </p>
              <input
                type="text"
                placeholder="Product / Room name"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                required
                className="min-h-10 w-full rounded-xl border border-white/20 bg-black/60 px-3 py-2 text-sm text-[#f5f5f4]"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Price"
                value={productPrice}
                onChange={(e) => setProductPrice(e.target.value)}
                className="min-h-10 w-full rounded-xl border border-white/20 bg-black/60 px-3 py-2 text-sm text-[#f5f5f4]"
              />
              <input
                type="text"
                placeholder="Short description"
                value={productDesc}
                onChange={(e) => setProductDesc(e.target.value)}
                className="min-h-10 w-full rounded-xl border border-white/20 bg-black/60 px-3 py-2 text-sm text-[#f5f5f4]"
              />
              <div>
                <label
                  htmlFor="product-photo-upload"
                  className="block text-[11px] font-medium text-[#d6d3d1]"
                >
                  Product Photo (Optional)
                </label>
                <input
                  id="product-photo-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoChange}
                  className="mt-1 block w-full text-xs text-[#d6d3d1] file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-white/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#f5f5f4]"
                />
                {isUploadingPhoto && (
                  <p className="mt-1 text-[11px] text-[#93c5fd]">
                    Uploading photo...
                  </p>
                )}
                {productImageUrl && (
                  <img
                    src={productImageUrl}
                    alt="Uploaded product preview"
                    className="mt-2 h-20 w-20 rounded-xl border border-white/20 object-cover"
                  />
                )}
              </div>
              {productStatus && (
                <p className="text-xs text-[#93c5fd]">{productStatus}</p>
              )}
              <button
                type="submit"
                disabled={isUploadingPhoto}
                className="maps-btn-secondary min-h-10 w-full cursor-pointer rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-60"
              >
                Add Product
              </button>
            </form>

            <Link
              href="/explore"
              className="maps-btn-primary inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Go to Explore</span>
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Compass, MapPin, Plus, UserCheck } from "lucide-react";
import EarthScene from "./EarthScene";
import AddPlaceExperience from "./AddPlaceExperience";

type AddStep = "home" | "choose" | "place" | "business" | "guide";

export default function LandingExperience() {
  const router = useRouter();
  const [isRotating, setIsRotating] = useState(true);
  const [step, setStep] = useState<AddStep>("home");
  const [isSignedIn, setIsSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mediaQuery.matches) {
      setIsRotating(false);
    }
    const handleChange = (event: MediaQueryListEvent) => {
      setIsRotating(!event.matches);
    };
    mediaQuery.addEventListener("change", handleChange);

    fetch("/api/auth/session")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { user?: { email?: string } | null } | null) => {
        setIsSignedIn(Boolean(data?.user?.email));
      })
      .catch(() => {
        setIsSignedIn(false);
      });

    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  const handleAddClick = async () => {
    if (isSignedIn === true) {
      setStep("choose");
      return;
    }
    if (isSignedIn === false) {
      router.push("/profile");
      return;
    }
    // If session check is still in flight, verify before allowing Add
    try {
      const res = await fetch("/api/auth/session");
      const data = (await res.json()) as { user?: { email?: string } | null };
      if (data.user?.email) {
        setIsSignedIn(true);
        setStep("choose");
      } else {
        setIsSignedIn(false);
        router.push("/profile");
      }
    } catch {
      router.push("/profile");
    }
  };

  if (step === "place") {
    return <AddPlaceExperience onBack={() => setStep("choose")} />;
  }

  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-black text-[#f5f5f4]">
      <EarthScene isRotating={isRotating} />

      <main className="pointer-events-none relative z-10 flex min-h-dvh items-center justify-center px-4">
        <h1 className="sr-only">Explore the World</h1>

        {step === "home" && (
          <nav
            aria-label="Primary"
            className="pointer-events-auto flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center"
          >
            <Link
              href="/explore"
              className="maps-btn-primary inline-flex min-h-12 min-w-40 items-center justify-center gap-2.5 rounded-full px-7 py-3 text-sm font-semibold shadow-lg"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Explore</span>
            </Link>

            <button
              type="button"
              onClick={handleAddClick}
              className="maps-btn-secondary inline-flex min-h-12 min-w-40 cursor-pointer items-center justify-center gap-2.5 rounded-full px-7 py-3 text-sm font-semibold backdrop-blur-md shadow-lg"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add</span>
            </button>
          </nav>
        )}

        {step === "choose" && (
          <div className="pointer-events-auto flex flex-col items-center gap-4">
            <div
              role="group"
              aria-label="Choose what to add"
              className="flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center"
            >
              <button
                type="button"
                onClick={() => setStep("place")}
                className="maps-btn-primary inline-flex min-h-12 min-w-44 items-center justify-center gap-2.5 rounded-full px-7 py-3 text-sm font-semibold shadow-lg"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>Add Place</span>
              </button>

              <button
                type="button"
                onClick={() => setStep("business")}
                className="maps-btn-secondary inline-flex min-h-12 min-w-44 cursor-pointer items-center justify-center gap-2.5 rounded-full px-7 py-3 text-sm font-semibold backdrop-blur-md shadow-lg"
              >
                <Building2 className="h-4 w-4" aria-hidden="true" />
                <span>Add Business</span>
              </button>

              <button
                type="button"
                onClick={() => setStep("guide")}
                className="maps-btn-secondary inline-flex min-h-12 min-w-48 cursor-pointer items-center justify-center gap-2.5 rounded-full px-7 py-3 text-sm font-semibold backdrop-blur-md shadow-lg"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>Register as a Guide</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setStep("home")}
              className="inline-flex min-h-9 items-center gap-1.5 px-2 py-1 text-xs font-medium text-[#d6d3d1] transition-colors hover:text-[#f5f5f4]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>
          </div>
        )}

        {(step === "business" || step === "guide") && (
          <div className="pointer-events-auto w-full max-w-md rounded-3xl border border-white/20 bg-black/45 p-6 text-center shadow-2xl backdrop-blur-xl sm:p-7">
            <div className="mb-3 flex justify-start">
              <button
                type="button"
                onClick={() => setStep("choose")}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 px-1 py-1 text-xs font-medium text-[#d6d3d1] transition-colors hover:text-[#f5f5f4]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
            </div>

            <h2 className="text-xl font-bold tracking-tight text-[#f5f5f4]">
              {step === "business" ? "Add Business" : "Register as a Guide"}
            </h2>
            <p className="mt-2 text-sm text-[#d6d3d1]">
              {step === "business"
                ? "Add a homestay or cultural business on this same page."
                : "Register as a local tour guide on this same page."}
            </p>
          </div>
        )}
      </main>
    </div>
  );
}

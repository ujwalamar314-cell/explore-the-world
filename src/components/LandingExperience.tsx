"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Compass, Plus } from "lucide-react";
import EarthScene from "./EarthScene";

export default function LandingExperience() {
  const [isRotating, setIsRotating] = useState(true);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mediaQuery.matches) {
      setIsRotating(false);
    }
    const handleChange = (event: MediaQueryListEvent) => {
      setIsRotating(!event.matches);
    };
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-black text-[#f5f5f4]">
      <EarthScene isRotating={isRotating} />

      <main className="pointer-events-none relative z-10 flex min-h-dvh items-center justify-center px-4">
        <h1 className="sr-only">Explore the World</h1>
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

          <Link
            href="/add"
            className="maps-btn-secondary inline-flex min-h-12 min-w-40 items-center justify-center gap-2.5 rounded-full px-7 py-3 text-sm font-semibold backdrop-blur-md shadow-lg"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add</span>
          </Link>
        </nav>
      </main>
    </div>
  );
}

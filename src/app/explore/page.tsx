import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export const metadata = {
  title: "Explore Map | Explore the World",
};

export default function ExplorePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-black px-4 text-center text-[#f5f5f4]">
      <div className="maps-panel w-full max-w-md rounded-3xl p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[rgba(26,115,232,0.18)] text-[#93c5fd]">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Explore Map</h1>
        <p className="mt-2 text-sm text-[#d6d3d1]">
          Interactive Google Maps–style discovery for homestays, local guides,
          tourism spots, and cultural businesses will be built here next.
        </p>
        <Link
          href="/"
          className="maps-btn-secondary mt-6 inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Globe</span>
        </Link>
      </div>
    </main>
  );
}

import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";

export const metadata = {
  title: "Add a Place | Explore the World",
};

export default function AddPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-black px-4 text-center text-[#f5f5f4]">
      <div className="maps-panel w-full max-w-md rounded-3xl p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[rgba(194,120,56,0.2)] text-[#f59e0b]">
          <Plus className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Add a Place</h1>
        <p className="mt-2 text-sm text-[#d6d3d1]">
          Host onboarding for homestays, local guides, and cultural businesses
          will be built here next.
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

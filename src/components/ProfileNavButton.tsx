"use client";

import Link from "next/link";
import { User } from "lucide-react";

export default function ProfileNavButton() {
  return (
    <Link
      href="/profile"
      aria-label="Profile"
      className="fixed right-5 top-4 z-40 inline-flex h-10 w-10 items-center justify-center text-[#f5f5f4] transition-opacity hover:opacity-75"
    >
      <User className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
    </Link>
  );
}

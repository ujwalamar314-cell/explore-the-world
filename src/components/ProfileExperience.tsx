"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, LogOut, Pencil, Trash2 } from "lucide-react";
import type { SessionUser } from "@/lib/auth";

interface ProfileItem {
  id: string;
  name: string;
  description: string;
  city: string;
  country: string;
}

type SectionKind = "place" | "business" | "guide";

export default function ProfileExperience() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [googleConfigured, setGoogleConfigured] = useState(true);

  const [devName, setDevName] = useState("");
  const [devEmail, setDevEmail] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [places, setPlaces] = useState<ProfileItem[]>([]);
  const [businesses, setBusinesses] = useState<ProfileItem[]>([]);
  const [guides, setGuides] = useState<ProfileItem[]>([]);

  const [editing, setEditing] = useState<{
    id: string;
    kind: SectionKind;
    name: string;
    description: string;
  } | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const loadEntries = useCallback(async () => {
    const res = await fetch("/api/profile/entries");
    if (!res.ok) return;
    const data = (await res.json()) as {
      ok: boolean;
      places?: ProfileItem[];
      businesses?: ProfileItem[];
      guides?: ProfileItem[];
    };
    if (data.ok) {
      setPlaces(data.places ?? []);
      setBusinesses(data.businesses ?? []);
      setGuides(data.guides ?? []);
    }
  }, []);

  const loadSession = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/session");
      if (res.ok) {
        const data = (await res.json()) as {
          user: SessionUser | null;
          googleConfigured: boolean;
        };
        setUser(data.user);
        setGoogleConfigured(data.googleConfigured);
        if (data.user) {
          await loadEntries();
        }
      }
    } finally {
      setLoading(false);
    }
  }, [loadEntries]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const handleDevSignIn = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: devName, email: devEmail }),
    });
    const data = (await res.json()) as {
      ok: boolean;
      user?: SessionUser;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.user) {
      setAuthError(data.error ?? "Sign-in failed.");
      return;
    }
    setUser(data.user);
    await loadEntries();
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setPlaces([]);
    setBusinesses([]);
    setGuides([]);
  };

  const handleSaveEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    setIsMutating(true);
    try {
      const url =
        editing.kind === "place"
          ? `/api/places/${encodeURIComponent(editing.id)}`
          : "/api/profile/entries";
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editing.id,
          name: editing.name,
          description: editing.description,
        }),
      });
      if (res.ok) {
        setEditing(null);
        await loadEntries();
      }
    } finally {
      setIsMutating(false);
    }
  };

  const handleDelete = async (id: string, kind: SectionKind) => {
    setIsMutating(true);
    try {
      const url =
        kind === "place"
          ? `/api/places/${encodeURIComponent(id)}`
          : `/api/profile/entries?id=${encodeURIComponent(id)}`;
      const res = await fetch(url, { method: "DELETE" });
      if (res.ok) {
        await loadEntries();
      }
    } finally {
      setIsMutating(false);
    }
  };

  const renderSection = (
    title: string,
    items: ProfileItem[],
    kind: SectionKind
  ) => (
    <section className="rounded-3xl border border-white/20 bg-black/45 p-5 backdrop-blur-xl sm:p-6">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-[#d6d3d1]">
        {title} ({items.length})
      </h2>

      {items.length === 0 ? (
        <p className="mt-3 text-xs text-[#a8a29e]">
          No {title.toLowerCase()} added yet.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item) => {
            const isEditingThis =
              editing?.id === item.id && editing?.kind === kind;

            return (
              <li
                key={item.id}
                className="rounded-2xl border border-white/15 bg-white/[0.04] p-4"
              >
                {isEditingThis && editing ? (
                  <form onSubmit={handleSaveEdit} className="space-y-3">
                    <input
                      type="text"
                      value={editing.name}
                      onChange={(e) =>
                        setEditing({ ...editing, name: e.target.value })
                      }
                      required
                      aria-label="Name"
                      className="min-h-10 w-full rounded-xl border border-white/20 bg-black/60 px-3 py-2 text-sm text-[#f5f5f4]"
                    />
                    <textarea
                      rows={2}
                      value={editing.description}
                      onChange={(e) =>
                        setEditing({ ...editing, description: e.target.value })
                      }
                      required
                      aria-label="Description"
                      className="w-full rounded-xl border border-white/20 bg-black/60 px-3 py-2 text-sm text-[#f5f5f4]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(null)}
                        className="maps-btn-secondary min-h-9 cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isMutating}
                        className="maps-btn-primary min-h-9 cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold disabled:opacity-60"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#f5f5f4]">
                        {item.name}
                      </p>
                      {(item.city || item.country) && (
                        <p className="mt-0.5 text-xs text-[#d6d3d1]">
                          {[item.city, item.country].filter(Boolean).join(", ")}
                        </p>
                      )}
                      <p className="mt-1.5 text-xs leading-relaxed text-[#e7e5e4]">
                        {item.description}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            id: item.id,
                            kind,
                            name: item.name,
                            description: item.description,
                          })
                        }
                        aria-label={`Edit ${item.name}`}
                        className="maps-btn-secondary inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id, kind)}
                        disabled={isMutating}
                        aria-label={`Delete ${item.name}`}
                        className="maps-btn-secondary inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#fca5a5] disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  return (
    <main className="relative min-h-dvh w-full bg-black px-4 py-6 text-[#f5f5f4] sm:px-6">
      <Link
        href="/"
        className="fixed left-5 top-4 z-30 inline-flex h-10 items-center gap-2 text-xs font-semibold text-[#f5f5f4] transition-opacity hover:opacity-80"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Home</span>
      </Link>

      {loading ? (
        <div className="flex min-h-[calc(100dvh-3rem)] items-center justify-center text-sm text-[#d6d3d1]">
          Loading profile...
        </div>
      ) : !user ? (
        <div className="flex min-h-[calc(100dvh-3rem)] items-center justify-center">
          <div className="w-full max-w-md p-6 text-center sm:p-8">
            <h1 className="text-xl font-bold tracking-tight">Sign In</h1>
            <p className="mt-2 text-xs text-[#d6d3d1]">
              Sign in with Google to view and manage your added places,
              businesses, and guides.
            </p>

            <a
              href="/api/auth/google"
              className="maps-btn-primary mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold shadow-md"
            >
              Continue with Google
            </a>

            {!googleConfigured && (
              <div className="mt-6 border-t border-white/15 pt-5 text-left">
                <p className="text-[11px] text-[#d6d3d1]">
                  Google OAuth keys (<code>GOOGLE_CLIENT_ID</code>,{" "}
                  <code>GOOGLE_CLIENT_SECRET</code>) are not set in{" "}
                  <code>.env.local</code>. Use local preview sign-in below:
                </p>
                <form onSubmit={handleDevSignIn} className="mt-3 space-y-3">
                  <input
                    type="text"
                    placeholder="Full Name"
                    value={devName}
                    onChange={(e) => setDevName(e.target.value)}
                    required
                    className="min-h-10 w-full rounded-xl border border-white/20 bg-black/60 px-3 py-2 text-sm text-[#f5f5f4]"
                  />
                  <input
                    type="email"
                    placeholder="Google Email"
                    value={devEmail}
                    onChange={(e) => setDevEmail(e.target.value)}
                    required
                    className="min-h-10 w-full rounded-xl border border-white/20 bg-black/60 px-3 py-2 text-sm text-[#f5f5f4]"
                  />
                  {authError && (
                    <p role="alert" className="text-xs text-[#fca5a5]">
                      {authError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="maps-btn-secondary min-h-10 w-full cursor-pointer rounded-full px-4 py-2 text-xs font-semibold"
                  >
                    Sign In (Local Preview)
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-6 pt-14">
          {/* User Name & Email */}
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/20 bg-black/45 p-6 backdrop-blur-xl">
            <div>
              <h1 className="text-xl font-bold text-[#f5f5f4]">{user.name}</h1>
              <p className="mt-0.5 text-sm text-[#d6d3d1]">{user.email}</p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="maps-btn-secondary inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </section>

          {/* Added Places, Businesses, and Guides */}
          {renderSection("Added Places", places, "place")}
          {renderSection("Added Businesses", businesses, "business")}
          {renderSection("Added Guides", guides, "guide")}
        </div>
      )}
    </main>
  );
}

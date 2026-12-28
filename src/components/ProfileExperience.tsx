"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  ImagePlus,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { formatPrice } from "@/lib/currency";

interface ProfileItem {
  id: string;
  name: string;
  description: string;
  city: string;
  country: string;
}

interface OrderItem {
  id: string;
  businessName: string;
  productName: string;
  quantity: number;
  totalPrice: number;
  status: string;
  createdAt: string;
}

interface ProductItem {
  id: string;
  name: string;
  price: number;
  description: string;
  imageUrl?: string;
}

type SectionKind = "place" | "business" | "guide";
export type ProfileSection =
  | "overview"
  | "places"
  | "businesses"
  | "guides"
  | "purchases";

interface ProfileExperienceProps {
  section?: ProfileSection;
}

export default function ProfileExperience({
  section = "overview",
}: ProfileExperienceProps) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [googleConfigured, setGoogleConfigured] = useState(true);

  const [devName, setDevName] = useState("");
  const [devEmail, setDevEmail] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [places, setPlaces] = useState<ProfileItem[]>([]);
  const [businesses, setBusinesses] = useState<ProfileItem[]>([]);
  const [guides, setGuides] = useState<ProfileItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);

  const [editing, setEditing] = useState<{
    id: string;
    kind: SectionKind;
    name: string;
    description: string;
  } | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [confirmingClearHistory, setConfirmingClearHistory] = useState(false);

  // Business Product Manager state
  const [managingBiz, setManagingBiz] = useState<ProfileItem | null>(null);
  const [bizProducts, setBizProducts] = useState<ProductItem[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);

  const [newProdName, setNewProdName] = useState("");
  const [newProdPrice, setNewProdPrice] = useState("");
  const [newProdDesc, setNewProdDesc] = useState("");
  const [newProdImg, setNewProdImg] = useState<string | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [prodMsg, setProdMsg] = useState<string | null>(null);
  const [isImportingExcel, setIsImportingExcel] = useState(false);
  const [uploadingProdId, setUploadingProdId] = useState<string | null>(null);

  const [editingProd, setEditingProd] = useState<{
    id: string;
    name: string;
    price: string;
    description: string;
  } | null>(null);

  const loadEntries = useCallback(async () => {
    const [entriesRes, ordersRes] = await Promise.all([
      fetch("/api/profile/entries"),
      fetch("/api/orders"),
    ]);

    if (entriesRes.ok) {
      const data = (await entriesRes.json()) as {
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
    }

    if (ordersRes.ok) {
      const oData = (await ordersRes.json()) as {
        ok: boolean;
        orders?: OrderItem[];
      };
      if (oData.ok) {
        setOrders(oData.orders ?? []);
      }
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

  const loadProductsForBiz = useCallback(async (businessId: string) => {
    setLoadingProducts(true);
    try {
      const res = await fetch(
        `/api/businesses/products?businessId=${encodeURIComponent(businessId)}`
      );
      if (res.ok) {
        const data = (await res.json()) as { products?: ProductItem[] };
        setBizProducts(data.products ?? []);
      }
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const handleOpenProducts = (biz: ProfileItem) => {
    setManagingBiz(biz);
    setProdMsg(null);
    setEditingProd(null);
    void loadProductsForBiz(biz.id);
  };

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
    setOrders([]);
    setManagingBiz(null);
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

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProdMsg(null);
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = (await res.json()) as { ok: boolean; url?: string; error?: string };
      if (!res.ok || !data.ok || !data.url) {
        setProdMsg(data.error ?? "Photo upload failed.");
        return;
      }
      setNewProdImg(data.url);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleClearProductForm = () => {
    setNewProdName("");
    setNewProdPrice("");
    setNewProdDesc("");
    setNewProdImg(null);
    setProdMsg(null);
    setFileInputKey((k) => k + 1);
  };

  const ALLOWED_PHOTO_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/avif",
  ]);
  const ALLOWED_PHOTO_EXT = /\.(jpe?g|png|webp|gif|avif)$/i;

  const isValidPhotoFile = (file: File) =>
    ALLOWED_PHOTO_TYPES.has(file.type) && ALLOWED_PHOTO_EXT.test(file.name);

  const handleDownloadExcelTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([["name", "price", "description"]]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Products");
    XLSX.writeFile(wb, "products-template.xlsx");
  };

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !managingBiz) return;

    setProdMsg(null);
    setIsImportingExcel(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        setProdMsg("Excel file is empty.");
        return;
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        wb.Sheets[firstSheet],
        { defval: "" }
      );

      let addedCount = 0;
      let lastError: string | null = null;
      for (const row of rows) {
        const normalized: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(row)) {
          normalized[k.trim().toLowerCase()] = v;
        }
        const nameKey = Object.keys(normalized).find(
          (k) =>
            k === "name" ||
            k === "product name" ||
            k === "product" ||
            k === "title" ||
            k === "item" ||
            k === "item name" ||
            k.includes("name") ||
            k.includes("product")
        );
        const rawName = nameKey ? normalized[nameKey] : "";
        const name = String(rawName).trim();
        if (!name) continue;

        const priceKey = Object.keys(normalized).find(
          (k) =>
            k === "price" ||
            k.includes("price") ||
            k.includes("cost") ||
            k.includes("rate") ||
            k.includes("amount")
        );
        const rawPrice = priceKey ? normalized[priceKey] : 0;
        const cleanedPrice =
          typeof rawPrice === "number"
            ? rawPrice
            : Number(String(rawPrice).replace(/[^0-9.-]/g, ""));
        const price = Number.isFinite(cleanedPrice) ? cleanedPrice : 0;

        const descKey = Object.keys(normalized).find(
          (k) => k === "description" || k === "desc" || k.includes("desc")
        );
        const description = String(descKey ? normalized[descKey] : "").trim();

        const res = await fetch("/api/businesses/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            businessId: managingBiz.id,
            name,
            price,
            description,
          }),
        });
        if (res.ok) {
          addedCount += 1;
        } else {
          const errData = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          if (errData.error) lastError = errData.error;
        }
      }

      if (addedCount === 0) {
        setProdMsg(lastError ?? "No valid rows found in Excel file.");
      } else {
        setProdMsg(`Imported ${addedCount} product(s) from Excel.`);
        await loadProductsForBiz(managingBiz.id);
      }
    } catch {
      setProdMsg("Could not read Excel file. Please use .xlsx, .xls, or .csv.");
    } finally {
      setIsImportingExcel(false);
    }
  };

  const handleItemPhotosUpload = async (
    productId: string,
    files: FileList | null
  ) => {
    if (!files || files.length === 0 || !managingBiz) return;
    const fileArray = Array.from(files);

    if (fileArray.some((f) => !isValidPhotoFile(f))) {
      setProdMsg(
        "Only photo files (JPG, PNG, WebP, GIF, AVIF) are allowed."
      );
      return;
    }

    setProdMsg(null);
    setUploadingProdId(productId);
    try {
      const uploadedUrls: string[] = [];
      for (const file of fileArray) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/uploads", { method: "POST", body: fd });
        const data = (await res.json()) as {
          ok: boolean;
          url?: string;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.url) {
          setProdMsg(data.error ?? "Photo upload failed.");
          return;
        }
        uploadedUrls.push(data.url);
      }

      if (uploadedUrls.length > 0) {
        await fetch("/api/businesses/products", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            businessId: managingBiz.id,
            productId,
            imageUrl: uploadedUrls[0],
          }),
        });
        setProdMsg(`Uploaded ${uploadedUrls.length} photo(s).`);
        await loadProductsForBiz(managingBiz.id);
      }
    } finally {
      setUploadingProdId(null);
    }
  };

  const handleAddProduct = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!managingBiz) return;
    setProdMsg(null);
    setIsMutating(true);
    try {
      const res = await fetch("/api/businesses/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: managingBiz.id,
          name: newProdName,
          price: Number(newProdPrice || 0),
          description: newProdDesc,
          imageUrl: newProdImg ?? undefined,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setProdMsg(data.error ?? "Could not add product.");
        return;
      }
      setNewProdName("");
      setNewProdPrice("");
      setNewProdDesc("");
      setNewProdImg(null);
      setFileInputKey((k) => k + 1);
      setProdMsg("Product added.");
      await loadProductsForBiz(managingBiz.id);
    } finally {
      setIsMutating(false);
    }
  };

  const handleSaveProductEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!managingBiz || !editingProd) return;
    setIsMutating(true);
    try {
      const res = await fetch("/api/businesses/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: managingBiz.id,
          productId: editingProd.id,
          name: editingProd.name,
          price: Number(editingProd.price || 0),
          description: editingProd.description,
        }),
      });
      if (res.ok) {
        setEditingProd(null);
        await loadProductsForBiz(managingBiz.id);
      }
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!managingBiz) return;
    setIsMutating(true);
    try {
      const res = await fetch(
        `/api/businesses/products?businessId=${encodeURIComponent(
          managingBiz.id
        )}&productId=${encodeURIComponent(productId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        await loadProductsForBiz(managingBiz.id);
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
    <section className="py-2">
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <p className="text-xs text-[#a8a29e]">
            No {title.toLowerCase()} added yet.
          </p>
          <Link
            href={`/?add=${kind}`}
            className="maps-btn-primary inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold shadow-md"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {kind === "place"
                ? "Add Place"
                : kind === "business"
                ? "Add Business"
                : "Register as a Guide"}
            </span>
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const isEditingThis =
              editing?.id === item.id && editing?.kind === kind;

            return (
              <li
                key={item.id}
                className="py-3"
              >
                {isEditingThis && editing ? (
                  <div className="fixed inset-0 z-20 flex items-center justify-center bg-black px-4">
                    <form
                      onSubmit={handleSaveEdit}
                      className="flex min-h-[520px] w-full max-w-md flex-col justify-center gap-6 rounded-3xl bg-white/[0.03] p-10"
                    >
                      <input
                        type="text"
                        value={editing.name}
                        onChange={(e) =>
                          setEditing({ ...editing, name: e.target.value })
                        }
                        required
                        aria-label="Name"
                        className="min-h-11 w-full rounded-2xl border border-white/20 bg-black/60 px-3.5 py-2 text-sm text-[#f5f5f4]"
                      />
                      <textarea
                        rows={6}
                        value={editing.description}
                        onChange={(e) =>
                          setEditing({ ...editing, description: e.target.value })
                        }
                        required
                        aria-label="Description"
                        className="w-full flex-1 rounded-2xl border border-white/20 bg-black/60 px-3.5 py-2.5 text-sm text-[#f5f5f4]"
                      />
                      <div className="flex items-center justify-center gap-8 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditing(null)}
                          className="min-h-9 cursor-pointer px-2 py-1.5 text-xs font-medium text-[#a8a29e] transition-colors hover:text-[#f5f5f4]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isMutating}
                          className="min-h-9 cursor-pointer px-2 py-1.5 text-xs font-semibold text-[#93c5fd] transition-opacity hover:opacity-80 disabled:opacity-60"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  </div>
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

                    <div className="flex shrink-0 items-center gap-3">
                      {kind === "place" && (
                        <Link
                          href={`/explore?placeId=${encodeURIComponent(item.id)}`}
                          aria-label={`Locate ${item.name} on map`}
                          title="Locate on map"
                          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center text-[#93c5fd] transition-opacity hover:opacity-75"
                        >
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      )}
                      {kind === "business" && (
                        <button
                          type="button"
                          onClick={() => handleOpenProducts(item)}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 px-1 text-xs font-semibold text-[#f5f5f4] transition-opacity hover:opacity-75"
                        >
                          <Package className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Products</span>
                        </button>
                      )}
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
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center text-[#d6d3d1] transition-opacity hover:opacity-75"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id, kind)}
                        disabled={isMutating}
                        aria-label={`Delete ${item.name}`}
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center text-[#fca5a5] transition-opacity hover:opacity-75 disabled:opacity-60"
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
      {/* Top-left horizontal bar: Home on overview, Profile on sub-pages */}
      <div className="fixed left-5 top-4 z-30 flex items-center gap-4">
        <Link
          href={section === "overview" ? "/" : "/profile"}
          className="inline-flex h-10 items-center gap-2 text-xs font-semibold text-[#f5f5f4] transition-opacity hover:opacity-80"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{section === "overview" ? "Home" : "Profile"}</span>
        </Link>
      </div>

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
        <div className="mx-auto max-w-6xl space-y-5 pt-16">
          {/* Main content for the selected profile route */}
          <div className="space-y-5">
            {section === "overview" && (() => {
              const manageCubes = [
                places.length > 0
                  ? {
                      id: "places",
                      href: "/profile/places",
                      label: "Manage Places",
                      count: places.length,
                    }
                  : null,
                businesses.length > 0
                  ? {
                      id: "businesses",
                      href: "/profile/businesses",
                      label: "Manage Businesses",
                      count: businesses.length,
                    }
                  : null,
                guides.length > 0
                  ? {
                      id: "guides",
                      href: "/profile/guides",
                      label: "Manage Guide Services",
                      count: guides.length,
                    }
                  : null,
              ].filter(
                (
                  item
                ): item is {
                  id: string;
                  href: string;
                  label: string;
                  count: number;
                } => item !== null
              );

              const hasEmptyContribution =
                places.length === 0 ||
                businesses.length === 0 ||
                guides.length === 0;

              return (
                <div className="flex min-h-[calc(100dvh-7rem)] flex-col justify-between">
                  <section className="flex flex-wrap items-center justify-between gap-4 py-4">
                    <div>
                      <h1 className="text-xl font-bold text-[#f5f5f4]">
                        {user.name}
                      </h1>
                      <p className="mt-0.5 text-sm text-[#d6d3d1]">
                        {user.email}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-2 px-2 py-2 text-xs font-semibold text-[#f5f5f4] transition-opacity hover:opacity-75"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sign Out</span>
                    </button>
                  </section>

                  <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6">
                    {manageCubes.length > 0 && (
                      <nav
                        aria-label="Manage contributions"
                        className="flex flex-wrap items-center justify-center gap-6"
                      >
                        {manageCubes.map((cube) => (
                          <Link
                            key={cube.id}
                            href={cube.href}
                            className="flex aspect-square w-44 flex-col items-center justify-center rounded-2xl bg-white/[0.04] p-5 text-center transition-colors hover:bg-white/[0.08] sm:w-52"
                          >
                            <span className="text-2xl font-bold text-[#f5f5f4]">
                              {cube.count}
                            </span>
                            <span className="mt-2 text-xs font-medium text-[#d6d3d1]">
                              {cube.label}
                            </span>
                          </Link>
                        ))}
                      </nav>
                    )}

                    {orders.length > 0 && (
                      <div className="flex justify-center">
                        <Link
                          href="/profile/purchases"
                          className="text-xs font-medium text-[#d6d3d1] transition-colors hover:text-[#f5f5f4]"
                        >
                          Purchases ({orders.length})
                        </Link>
                      </div>
                    )}
                  </div>

                  {hasEmptyContribution && (
                    <div className="flex justify-center pb-4">
                      <Link
                        href="/?add=choose"
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 px-2 py-1.5 text-xs font-semibold text-[#f5f5f4] transition-opacity hover:opacity-75"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add</span>
                      </Link>
                    </div>
                  )}
                </div>
              );
            })()}

            {section === "places" && renderSection("Places", places, "place")}

            {section === "businesses" &&
              !managingBiz &&
              renderSection("Businesses", businesses, "business")}

            {section === "businesses" && managingBiz && (
              <section className="space-y-5 py-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setManagingBiz(null)}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#d6d3d1] hover:text-[#f5f5f4]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Back to Businesses</span>
                  </button>
                  <span className="text-xs font-semibold text-[#93c5fd]">
                    {managingBiz.name}
                  </span>
                </div>

                {/* Add Product Form */}
                <form
                  onSubmit={handleAddProduct}
                  className="space-y-6 rounded-3xl bg-white/[0.03] p-9"
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]">
                    Add Product
                  </p>
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <input
                      type="text"
                      placeholder="Product / Room name"
                      value={newProdName}
                      onChange={(e) => setNewProdName(e.target.value)}
                      required
                      className="min-h-11 rounded-2xl border border-white/20 bg-black/60 px-3.5 py-2 text-sm text-[#f5f5f4]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Price"
                      value={newProdPrice}
                      onChange={(e) => setNewProdPrice(e.target.value)}
                      required
                      className="min-h-11 rounded-2xl border border-white/20 bg-black/60 px-3.5 py-2 text-sm text-[#f5f5f4]"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Short description"
                    value={newProdDesc}
                    onChange={(e) => setNewProdDesc(e.target.value)}
                    className="min-h-11 w-full rounded-2xl border border-white/20 bg-black/60 px-3.5 py-2 text-sm text-[#f5f5f4]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#d6d3d1]">
                        <FileSpreadsheet
                          className="h-3.5 w-3.5 text-[#93c5fd]"
                          aria-hidden="true"
                        />
                        <span>Import Product List</span>
                      </span>
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        disabled={isImportingExcel}
                        onChange={handleExcelImport}
                        aria-label="Import product list from Excel"
                        className="text-xs text-[#d6d3d1] file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-white/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#f5f5f4]"
                      />
                      <button
                        type="button"
                        onClick={handleDownloadExcelTemplate}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#93c5fd] hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sample Excel (.xlsx)</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      {(newProdName || newProdPrice || newProdDesc) && (
                        <button
                          type="button"
                          onClick={handleClearProductForm}
                          className="maps-btn-secondary inline-flex min-h-10 cursor-pointer items-center rounded-full px-4 py-2 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={isMutating || uploadingPhoto}
                        className="maps-btn-primary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold disabled:opacity-60"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {uploadingPhoto ? "Uploading..." : "Add Product"}
                        </span>
                      </button>
                    </div>
                  </div>
                  {isImportingExcel && (
                    <p className="text-xs text-[#93c5fd]">
                      Importing products from Excel...
                    </p>
                  )}
                  {prodMsg && <p className="text-xs text-[#93c5fd]">{prodMsg}</p>}
                </form>

                {/* Manage Added Products */}
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#d6d3d1]">
                    Added Products ({bizProducts.length})
                  </h2>
                  {loadingProducts ? (
                    <p className="py-4 text-xs text-[#d6d3d1]">
                      Loading products...
                    </p>
                  ) : bizProducts.length === 0 ? (
                    <p className="py-4 text-xs text-[#a8a29e]">
                      No products added yet.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2.5">
                      {bizProducts.map((prod) => {
                        const isEditingThis = editingProd?.id === prod.id;
                        return (
                          <li
                            key={prod.id}
                            className="rounded-2xl bg-white/[0.04] p-3.5"
                          >
                            {isEditingThis && editingProd ? (
                              <form
                                onSubmit={handleSaveProductEdit}
                                className="space-y-2.5"
                              >
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                  <input
                                    type="text"
                                    value={editingProd.name}
                                    onChange={(e) =>
                                      setEditingProd({
                                        ...editingProd,
                                        name: e.target.value,
                                      })
                                    }
                                    required
                                    className="min-h-9 rounded-xl border border-white/20 bg-black/60 px-3 py-1.5 text-sm text-[#f5f5f4]"
                                  />
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={editingProd.price}
                                    onChange={(e) =>
                                      setEditingProd({
                                        ...editingProd,
                                        price: e.target.value,
                                      })
                                    }
                                    required
                                    className="min-h-9 rounded-xl border border-white/20 bg-black/60 px-3 py-1.5 text-sm text-[#f5f5f4]"
                                  />
                                </div>
                                <input
                                  type="text"
                                  value={editingProd.description}
                                  onChange={(e) =>
                                    setEditingProd({
                                      ...editingProd,
                                      description: e.target.value,
                                    })
                                  }
                                  className="min-h-9 w-full rounded-xl border border-white/20 bg-black/60 px-3 py-1.5 text-sm text-[#f5f5f4]"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingProd(null)}
                                    className="maps-btn-secondary min-h-8 cursor-pointer rounded-full px-3 py-1 text-xs"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={isMutating}
                                    className="maps-btn-primary min-h-8 cursor-pointer rounded-full px-3 py-1 text-xs font-semibold"
                                  >
                                    Save
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-3">
                                  {prod.imageUrl && (
                                    <img
                                      src={prod.imageUrl}
                                      alt={prod.name}
                                      className="h-12 w-12 shrink-0 rounded-xl object-cover"
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-[#f5f5f4]">
                                      {prod.name}
                                    </p>
                                    <p className="text-xs font-semibold text-[#93c5fd]">
                                      {formatPrice(prod.price, managingBiz.country)}
                                    </p>
                                    {prod.description && (
                                      <p className="truncate text-xs text-[#d6d3d1]">
                                        {prod.description}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-2">
                                  <label className="inline-flex h-8 cursor-pointer items-center gap-1 px-2 text-xs font-medium text-[#93c5fd] transition-opacity hover:opacity-75">
                                    <ImagePlus
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      {uploadingProdId === prod.id
                                        ? "Uploading..."
                                        : "Photo(s)"}
                                    </span>
                                    <input
                                      type="file"
                                      multiple
                                      accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                                      disabled={uploadingProdId === prod.id}
                                      onChange={(ev) => {
                                        void handleItemPhotosUpload(
                                          prod.id,
                                          ev.target.files
                                        );
                                        ev.target.value = "";
                                      }}
                                      className="sr-only"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingProd({
                                        id: prod.id,
                                        name: prod.name,
                                        price: String(prod.price),
                                        description: prod.description,
                                      })
                                    }
                                    aria-label={`Edit ${prod.name}`}
                                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center text-[#d6d3d1] transition-opacity hover:opacity-75"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteProduct(prod.id)}
                                    disabled={isMutating}
                                    aria-label={`Delete ${prod.name}`}
                                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center text-[#fca5a5] transition-opacity hover:opacity-75 disabled:opacity-60"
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
                </div>
              </section>
            )}

            {section === "guides" && renderSection("Guides", guides, "guide")}

            {section === "purchases" && (
              <section className="py-2">
                {orders.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#a8a29e]">
                    No purchases or bookings yet.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="flex justify-end">
                      {confirmingClearHistory ? (
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <span className="text-[#d6d3d1]">
                            Clear your purchase history?
                          </span>
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={async () => {
                              setIsMutating(true);
                              try {
                                const res = await fetch("/api/orders", {
                                  method: "DELETE",
                                });
                                if (res.ok) {
                                  setOrders([]);
                                  setConfirmingClearHistory(false);
                                }
                              } finally {
                                setIsMutating(false);
                              }
                            }}
                            className="cursor-pointer font-semibold text-[#fca5a5] transition-opacity hover:opacity-80 disabled:opacity-50"
                          >
                            {isMutating ? "Clearing..." : "Clear"}
                          </button>
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => setConfirmingClearHistory(false)}
                            className="cursor-pointer font-medium text-[#a8a29e] transition-colors hover:text-[#f5f5f4] disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => setConfirmingClearHistory(true)}
                          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#a8a29e] transition-colors hover:text-[#f5f5f4] disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Clear History</span>
                        </button>
                      )}
                    </div>

                    <ul className="space-y-2.5">
                    {orders.map((ord) => (
                      <li
                        key={ord.id}
                        className="flex items-center justify-between gap-3 py-3 text-xs"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#f5f5f4]">
                            {ord.productName}
                          </p>
                          <p className="mt-0.5 text-[#d6d3d1]">
                            {ord.businessName} · Qty {ord.quantity}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-[#93c5fd]">
                            ${ord.totalPrice.toFixed(2)}
                          </p>
                          <p className="mt-0.5 text-[10px] uppercase tracking-wider text-[#a8a29e]">
                            {ord.status}
                          </p>
                        </div>
                      </li>
                    ))}
                    </ul>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

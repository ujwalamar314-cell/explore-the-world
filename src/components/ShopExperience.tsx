"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { formatPrice } from "@/lib/currency";

export interface ShopBusiness {
  id: string;
  name: string;
  businessType: "accommodation" | "shop";
  description: string;
  city: string;
  country: string;
}

interface ProductItem {
  id: string;
  name: string;
  price: number;
  description: string;
  imageUrl?: string;
}

interface CartItem {
  product: ProductItem;
  quantity: number;
}

type SortOption = "featured" | "price-asc" | "price-desc" | "name-asc";
type PriceFilter = "all" | "under-25" | "25-100" | "over-100";

interface ShopExperienceProps {
  business: ShopBusiness;
  backHref: string;
}

export default function ShopExperience({
  business,
  backHref,
}: ShopExperienceProps) {
  const router = useRouter();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Search, sort, and filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("featured");
  const [priceFilter, setPriceFilter] = useState<PriceFilter>("all");

  // Cart & drawer state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [activeProduct, setActiveProduct] = useState<ProductItem | null>(null);
  const [detailQty, setDetailQty] = useState(1);

  // Checkout state
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [isOrdering, setIsOrdering] = useState(false);
  const [orderConfirmed, setOrderConfirmed] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  const storageKey = `etw_cart_${business.id}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as CartItem[];
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart, storageKey]);

  useEffect(() => {
    let cancelled = false;
    async function loadProducts() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/businesses/products?businessId=${encodeURIComponent(business.id)}`
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { products?: ProductItem[] };
        if (!cancelled) {
          setProducts(data.products ?? []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadProducts();
    return () => {
      cancelled = true;
    };
  }, [business.id]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = products.filter((p) => {
      if (q) {
        const matchName = p.name.toLowerCase().includes(q);
        const matchDesc = p.description.toLowerCase().includes(q);
        if (!matchName && !matchDesc) return false;
      }
      if (priceFilter === "under-25" && p.price >= 25) return false;
      if (priceFilter === "25-100" && (p.price < 25 || p.price > 100)) return false;
      if (priceFilter === "over-100" && p.price <= 100) return false;
      return true;
    });

    if (sortBy === "price-asc") {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (sortBy === "price-desc") {
      list = [...list].sort((a, b) => b.price - a.price);
    } else if (sortBy === "name-asc") {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    }

    return list;
  }, [priceFilter, products, searchQuery, sortBy]);

  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [cart]
  );

  const addToCart = (product: ProductItem, qty = 1) => {
    setOrderConfirmed(false);
    setOrderError(null);
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
        return next;
      }
      return [...prev, { product, quantity: qty }];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.product.id === productId
            ? { ...c, quantity: c.quantity + delta }
            : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((c) => c.product.id !== productId));
  };

  const handleBuyNow = (product: ProductItem, qty = 1) => {
    addToCart(product, qty);
    setActiveProduct(null);
    setIsCartOpen(true);
  };

  const handlePlaceOrder = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (cart.length === 0) return;

    setOrderError(null);
    setIsOrdering(true);

    try {
      for (const item of cart) {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            businessId: business.id,
            businessName: business.name,
            productId: item.product.id,
            productName: item.product.name,
            unitPrice: item.product.price,
            quantity: item.quantity,
          }),
        });

        if (res.status === 401) {
          router.push("/profile");
          return;
        }

        if (!res.ok) {
          const data = (await res.json()) as { error?: string };
          setOrderError(data.error ?? "Failed to place order.");
          return;
        }
      }

      setCart([]);
      setDeliveryAddress("");
      setOrderConfirmed(true);
    } catch {
      setOrderError("Network error while placing order.");
    } finally {
      setIsOrdering(false);
    }
  };

  return (
    <main className="relative min-h-dvh w-full bg-black px-4 py-6 text-[#f5f5f4] sm:px-8">
      {/* Fixed top-left Back matching other pages */}
      <Link
        href={backHref}
        className="fixed left-5 top-4 z-30 inline-flex h-10 items-center gap-2 text-xs font-semibold text-[#f5f5f4] transition-opacity hover:opacity-80"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back</span>
      </Link>

      <div className="mx-auto max-w-6xl space-y-6 pt-12">
        {/* Top Bar: Storefront Info + Borderless Cart Button */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
              {business.name}
            </h1>
            {(business.city || business.country) && (
              <p className="text-xs text-[#d6d3d1]">
                {[business.city, business.country].filter(Boolean).join(", ")}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setOrderConfirmed(false);
              setIsCartOpen(true);
            }}
            className="relative inline-flex min-h-10 cursor-pointer items-center gap-2 px-2 py-2 text-xs font-semibold text-[#f5f5f4] transition-opacity hover:opacity-75"
          >
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            <span>Cart</span>
            {totalItems > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1a73e8] px-1.5 text-[11px] font-bold text-white">
                {totalItems}
              </span>
            )}
          </button>
        </header>

        {/* Search, Filter & Sort Toolbar (no outer border/background; pill search; borderless selects) */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <search className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a8a29e]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search in ${business.name}...`}
              aria-label={`Search products in ${business.name}`}
              className="min-h-11 w-full rounded-full border border-white/20 bg-black/60 pl-11 pr-5 text-sm text-[#f5f5f4] placeholder:text-[#a8a29e]"
            />
          </search>

          <div className="flex flex-wrap items-center gap-4">
            <select
              aria-label="Filter by price"
              value={priceFilter}
              onChange={(e) => setPriceFilter(e.target.value as PriceFilter)}
              className="min-h-10 cursor-pointer border-0 bg-transparent px-2 py-2 text-xs font-medium text-[#d6d3d1] hover:text-[#f5f5f4]"
            >
              <option value="all" className="bg-[#0b0d11] text-[#f5f5f4]">
                All Prices
              </option>
              <option value="under-25" className="bg-[#0b0d11] text-[#f5f5f4]">
                Under {formatPrice(25, business.country)}
              </option>
              <option value="25-100" className="bg-[#0b0d11] text-[#f5f5f4]">
                {formatPrice(25, business.country)} – {formatPrice(100, business.country)}
              </option>
              <option value="over-100" className="bg-[#0b0d11] text-[#f5f5f4]">
                {formatPrice(100, business.country)}+
              </option>
            </select>

            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-h-10 cursor-pointer border-0 bg-transparent px-2 py-2 text-xs font-medium text-[#d6d3d1] hover:text-[#f5f5f4]"
            >
              <option value="featured" className="bg-[#0b0d11] text-[#f5f5f4]">
                Sort: Featured
              </option>
              <option value="price-asc" className="bg-[#0b0d11] text-[#f5f5f4]">
                Price: Low to High
              </option>
              <option value="price-desc" className="bg-[#0b0d11] text-[#f5f5f4]">
                Price: High to Low
              </option>
              <option value="name-asc" className="bg-[#0b0d11] text-[#f5f5f4]">
                Name: A to Z
              </option>
            </select>
          </div>
        </section>

        {/* Product Grid */}
        {loading ? (
          <div className="py-16 text-center text-sm text-[#d6d3d1]">
            Loading products...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-3xl border border-white/15 bg-white/[0.02] p-12 text-center">
            <Package className="mx-auto h-8 w-8 text-[#a8a29e]" aria-hidden="true" />
            <p className="mt-3 text-sm text-[#d6d3d1]">
              {products.length === 0
                ? "No products listed in this store yet."
                : "No products matched your search or filters."}
            </p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((prod) => (
              <li
                key={prod.id}
                className="flex flex-col overflow-hidden rounded-3xl border border-white/15 bg-white/[0.03] transition-colors hover:border-white/30"
              >
                <button
                  type="button"
                  onClick={() => {
                    setDetailQty(1);
                    setActiveProduct(prod);
                  }}
                  className="group relative aspect-[4/3] w-full cursor-pointer overflow-hidden bg-white/[0.04] text-left"
                >
                  {prod.imageUrl ? (
                    <img
                      src={prod.imageUrl}
                      alt={prod.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#a8a29e]">
                      <Package className="h-10 w-10" aria-hidden="true" />
                    </div>
                  )}
                </button>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setDetailQty(1);
                        setActiveProduct(prod);
                      }}
                      className="cursor-pointer text-left text-base font-semibold text-[#f5f5f4] hover:text-[#93c5fd]"
                    >
                      {prod.name}
                    </button>

                    <p className="mt-1 text-lg font-bold text-[#93c5fd]">
                      {formatPrice(prod.price, business.country)}
                    </p>

                    {prod.description && (
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#d6d3d1]">
                        {prod.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => addToCart(prod, 1)}
                      className="maps-btn-secondary flex-1 min-h-10 cursor-pointer rounded-full px-3 py-2 text-xs font-semibold"
                    >
                      Add to Cart
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBuyNow(prod, 1)}
                      className="maps-btn-primary flex-1 min-h-10 cursor-pointer rounded-full px-3 py-2 text-xs font-semibold"
                    >
                      {business.businessType === "accommodation" ? "Book Now" : "Buy Now"}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Product Detail Quick-View Modal */}
      {activeProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeProduct.name}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-white/20 bg-[#0b0d11] shadow-2xl">
            <button
              type="button"
              onClick={() => setActiveProduct(null)}
              aria-label="Close product details"
              className="absolute right-4 top-4 z-10 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/60 text-[#f5f5f4] hover:bg-black/80"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="aspect-[16/10] w-full bg-white/[0.04]">
              {activeProduct.imageUrl ? (
                <img
                  src={activeProduct.imageUrl}
                  alt={activeProduct.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[#a8a29e]">
                  <Package className="h-12 w-12" aria-hidden="true" />
                </div>
              )}
            </div>

            <div className="p-6">
              <h2 className="text-xl font-bold text-[#f5f5f4]">
                {activeProduct.name}
              </h2>
              <p className="mt-1 text-xl font-bold text-[#93c5fd]">
                {formatPrice(activeProduct.price, business.country)}
              </p>
              {activeProduct.description && (
                <p className="mt-3 text-sm leading-relaxed text-[#d6d3d1]">
                  {activeProduct.description}
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                <div className="inline-flex items-center gap-3 rounded-full border border-white/20 bg-white/[0.04] px-3 py-1.5">
                  <button
                    type="button"
                    onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="cursor-pointer p-1 text-[#f5f5f4]"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="min-w-6 text-center text-sm font-semibold">
                    {detailQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDetailQty((q) => q + 1)}
                    aria-label="Increase quantity"
                    className="cursor-pointer p-1 text-[#f5f5f4]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex flex-1 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      addToCart(activeProduct, detailQty);
                      setActiveProduct(null);
                    }}
                    className="maps-btn-secondary flex-1 min-h-11 cursor-pointer rounded-full px-4 py-2 text-xs font-semibold"
                  >
                    Add to Cart
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBuyNow(activeProduct, detailQty)}
                    className="maps-btn-primary flex-1 min-h-11 cursor-pointer rounded-full px-4 py-2 text-xs font-semibold"
                  >
                    {business.businessType === "accommodation" ? "Book Now" : "Buy Now"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Cart & Checkout Drawer */}
      {isCartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Cart"
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
        >
          <div className="flex h-full w-full max-w-md flex-col border-l border-white/20 bg-[#0b0d11] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/15 pb-4">
              <h2 className="text-lg font-bold text-[#f5f5f4]">
                Your Cart ({totalItems})
              </h2>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                aria-label="Close cart"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#d6d3d1] hover:text-[#f5f5f4]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {orderConfirmed ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <CheckCircle2
                  className="h-12 w-12 text-[#93c5fd]"
                  aria-hidden="true"
                />
                <h3 className="mt-3 text-lg font-bold text-[#f5f5f4]">
                  Order Confirmed
                </h3>
                <p className="mt-1 text-xs text-[#d6d3d1]">
                  Your purchase has been saved to your account history.
                </p>
                <Link
                  href="/profile/purchases"
                  className="maps-btn-primary mt-6 inline-flex min-h-11 items-center justify-center rounded-full px-6 py-2.5 text-xs font-semibold"
                >
                  View Purchase History
                </Link>
              </div>
            ) : cart.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center text-xs text-[#a8a29e]">
                Your cart is empty.
              </div>
            ) : (
              <>
                <ul className="flex-1 space-y-3 overflow-y-auto py-4">
                  {cart.map((item) => (
                    <li
                      key={item.product.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.04] p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {item.product.imageUrl && (
                          <img
                            src={item.product.imageUrl}
                            alt={item.product.name}
                            className="h-12 w-12 shrink-0 rounded-xl object-cover"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#f5f5f4]">
                            {item.product.name}
                          </p>
                          <p className="text-xs font-semibold text-[#93c5fd]">
                            {formatPrice(item.product.price * item.quantity, business.country)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-2 py-1 text-xs">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.product.id, -1)}
                            aria-label={`Decrease ${item.product.name} quantity`}
                            className="cursor-pointer p-0.5"
                          >
                            <Minus className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <span className="min-w-4 text-center font-semibold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.product.id, 1)}
                            aria-label={`Increase ${item.product.name} quantity`}
                            className="cursor-pointer p-0.5"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeFromCart(item.product.id)}
                          aria-label={`Remove ${item.product.name}`}
                          className="cursor-pointer p-1 text-[#fca5a5] hover:opacity-80"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                <form
                  onSubmit={handlePlaceOrder}
                  className="space-y-3 border-t border-white/15 pt-4"
                >
                  <input
                    type="text"
                    placeholder={
                      business.businessType === "accommodation"
                        ? "Check-in dates / guest notes (optional)"
                        : "Delivery address / notes (optional)"
                    }
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    className="min-h-10 w-full rounded-xl border border-white/20 bg-black/60 px-3 py-2 text-xs text-[#f5f5f4]"
                  />

                  <div className="flex items-center justify-between text-sm font-bold">
                    <span>Total</span>
                    <span className="text-[#93c5fd]">
                      {formatPrice(subtotal, business.country)}
                    </span>
                  </div>

                  {orderError && (
                    <p role="alert" className="text-xs text-[#fca5a5]">
                      {orderError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isOrdering}
                    className="maps-btn-primary min-h-12 w-full cursor-pointer rounded-full px-6 py-3 text-sm font-semibold disabled:opacity-60"
                  >
                    {isOrdering ? "Placing Order..." : "Place Order"}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

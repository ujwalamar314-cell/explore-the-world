import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PlaceItem } from "@/data/places";

const PLACES_PATH = path.join(process.cwd(), "data", "user-places.json");
const ENTRIES_PATH = path.join(process.cwd(), "data", "user-entries.json");
const PRODUCTS_PATH = path.join(process.cwd(), "data", "business-products.json");
const ORDERS_PATH = path.join(process.cwd(), "data", "orders.json");
const ORDER_CLEARS_PATH = path.join(
  process.cwd(),
  "data",
  "order-history-clears.json"
);

export interface UserEntry {
  id: string;
  kind: "business" | "guide";
  businessType?: "accommodation" | "shop";
  name: string;
  description: string;
  phone?: string;
  city?: string;
  state?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  dbUrl?: string;
  ownerEmail: string;
  createdAt: string;
}

export interface BusinessProduct {
  id: string;
  businessId: string;
  name: string;
  price: number;
  description: string;
  imageUrl?: string;
  createdAt: string;
}

export interface OrderRecord {
  id: string;
  buyerEmail: string;
  buyerName: string;
  businessId: string;
  businessName: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  status: "confirmed" | "cancelled";
  createdAt: string;
}

export async function readUserPlaces(): Promise<PlaceItem[]> {
  try {
    const raw = await readFile(PLACES_PATH, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as PlaceItem[]) : [];
  } catch {
    return [];
  }
}

async function writeUserPlaces(items: PlaceItem[]): Promise<void> {
  await mkdir(path.dirname(PLACES_PATH), { recursive: true });
  await writeFile(PLACES_PATH, JSON.stringify(items, null, 2), "utf8");
}

export async function appendUserPlace(place: PlaceItem): Promise<void> {
  const existing = await readUserPlaces();
  existing.unshift(place);
  await writeUserPlaces(existing);
}

export async function updateUserPlace(
  id: string,
  ownerEmail: string,
  updates: { name: string; description: string }
): Promise<PlaceItem | null> {
  const existing = await readUserPlaces();
  const idx = existing.findIndex(
    (p) => p.id === id && p.ownerEmail?.toLowerCase() === ownerEmail.toLowerCase()
  );
  if (idx === -1) return null;

  existing[idx] = {
    ...existing[idx],
    name: updates.name,
    description: updates.description,
  };
  await writeUserPlaces(existing);
  return existing[idx];
}

export async function deleteUserPlace(
  id: string,
  ownerEmail: string
): Promise<boolean> {
  const existing = await readUserPlaces();
  const filtered = existing.filter(
    (p) => !(p.id === id && p.ownerEmail?.toLowerCase() === ownerEmail.toLowerCase())
  );
  if (filtered.length === existing.length) return false;
  await writeUserPlaces(filtered);
  return true;
}

export async function readUserEntries(): Promise<UserEntry[]> {
  try {
    const raw = await readFile(ENTRIES_PATH, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as UserEntry[]) : [];
  } catch {
    return [];
  }
}

async function writeUserEntries(items: UserEntry[]): Promise<void> {
  await mkdir(path.dirname(ENTRIES_PATH), { recursive: true });
  await writeFile(ENTRIES_PATH, JSON.stringify(items, null, 2), "utf8");
}

export async function appendUserEntry(entry: UserEntry): Promise<void> {
  const existing = await readUserEntries();
  existing.unshift(entry);
  await writeUserEntries(existing);
}

export async function updateUserEntry(
  id: string,
  ownerEmail: string,
  updates: { name: string; description: string }
): Promise<UserEntry | null> {
  const existing = await readUserEntries();
  const idx = existing.findIndex(
    (e) => e.id === id && e.ownerEmail.toLowerCase() === ownerEmail.toLowerCase()
  );
  if (idx === -1) return null;

  existing[idx] = {
    ...existing[idx],
    name: updates.name,
    description: updates.description,
  };
  await writeUserEntries(existing);
  return existing[idx];
}

export async function deleteUserEntry(
  id: string,
  ownerEmail: string
): Promise<boolean> {
  const existing = await readUserEntries();
  const filtered = existing.filter(
    (e) => !(e.id === id && e.ownerEmail.toLowerCase() === ownerEmail.toLowerCase())
  );
  if (filtered.length === existing.length) return false;
  await writeUserEntries(filtered);
  return true;
}

export async function readBusinessProducts(
  businessId: string
): Promise<BusinessProduct[]> {
  try {
    const raw = await readFile(PRODUCTS_PATH, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as BusinessProduct[]).filter(
      (p) => p.businessId === businessId
    );
  } catch {
    return [];
  }
}

export async function appendBusinessProduct(
  product: BusinessProduct
): Promise<void> {
  let existing: BusinessProduct[] = [];
  try {
    const raw = await readFile(PRODUCTS_PATH, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) existing = parsed as BusinessProduct[];
  } catch {
    existing = [];
  }
  existing.unshift(product);
  await mkdir(path.dirname(PRODUCTS_PATH), { recursive: true });
  await writeFile(PRODUCTS_PATH, JSON.stringify(existing, null, 2), "utf8");
}

export async function updateBusinessProduct(
  productId: string,
  businessId: string,
  updates: { name?: string; price?: number; description?: string; imageUrl?: string }
): Promise<boolean> {
  let existing: BusinessProduct[] = [];
  try {
    const raw = await readFile(PRODUCTS_PATH, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) existing = parsed as BusinessProduct[];
  } catch {
    return false;
  }
  const idx = existing.findIndex(
    (p) => p.id === productId && p.businessId === businessId
  );
  if (idx === -1) return false;
  existing[idx] = {
    ...existing[idx],
    ...(updates.name !== undefined ? { name: updates.name } : {}),
    ...(updates.price !== undefined ? { price: updates.price } : {}),
    ...(updates.description !== undefined ? { description: updates.description } : {}),
    ...(updates.imageUrl !== undefined ? { imageUrl: updates.imageUrl } : {}),
  };
  await writeFile(PRODUCTS_PATH, JSON.stringify(existing, null, 2), "utf8");
  return true;
}

export async function deleteBusinessProduct(
  productId: string,
  businessId: string
): Promise<boolean> {
  let existing: BusinessProduct[] = [];
  try {
    const raw = await readFile(PRODUCTS_PATH, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) existing = parsed as BusinessProduct[];
  } catch {
    return false;
  }
  const filtered = existing.filter(
    (p) => !(p.id === productId && p.businessId === businessId)
  );
  if (filtered.length === existing.length) return false;
  await writeFile(PRODUCTS_PATH, JSON.stringify(filtered, null, 2), "utf8");
  return true;
}

export async function readUserOrders(buyerEmail: string): Promise<OrderRecord[]> {
  try {
    const raw = await readFile(ORDERS_PATH, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as OrderRecord[]).filter(
      (o) => o.buyerEmail.toLowerCase() === buyerEmail.toLowerCase()
    );
  } catch {
    return [];
  }
}

export async function appendOrder(order: OrderRecord): Promise<void> {
  let existing: OrderRecord[] = [];
  try {
    const raw = await readFile(ORDERS_PATH, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) existing = parsed as OrderRecord[];
  } catch {
    existing = [];
  }
  existing.unshift(order);
  await mkdir(path.dirname(ORDERS_PATH), { recursive: true });
  await writeFile(ORDERS_PATH, JSON.stringify(existing, null, 2), "utf8");
}

export async function getOrderHistoryClearedAt(
  buyerEmail: string
): Promise<string | null> {
  try {
    const raw = await readFile(ORDER_CLEARS_PATH, "utf8");
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed[buyerEmail.toLowerCase()] ?? null;
  } catch {
    return null;
  }
}

export async function setOrderHistoryClearedAt(
  buyerEmail: string,
  clearedAt: string
): Promise<void> {
  let map: Record<string, string> = {};
  try {
    const raw = await readFile(ORDER_CLEARS_PATH, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      map = parsed as Record<string, string>;
    }
  } catch {
    map = {};
  }
  map[buyerEmail.toLowerCase()] = clearedAt;
  await mkdir(path.dirname(ORDER_CLEARS_PATH), { recursive: true });
  await writeFile(ORDER_CLEARS_PATH, JSON.stringify(map, null, 2), "utf8");
}

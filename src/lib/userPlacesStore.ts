import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PlaceItem } from "@/data/places";

const PLACES_PATH = path.join(process.cwd(), "data", "user-places.json");
const ENTRIES_PATH = path.join(process.cwd(), "data", "user-entries.json");

export interface UserEntry {
  id: string;
  kind: "business" | "guide";
  name: string;
  description: string;
  city?: string;
  country?: string;
  ownerEmail: string;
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

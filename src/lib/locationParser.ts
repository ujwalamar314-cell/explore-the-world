export interface ParsedCoords {
  lat: number;
  lng: number;
}

function isValidCoords(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Parses a coordinate pair ("12.9716, 77.5946" or "12.9716 77.5946")
 * or a full Google Maps URL containing @lat,lng, !3dlat!4dlng, q=lat,lng, or ll=lat,lng.
 */
export function parseLocationInput(raw: string): ParsedCoords | null {
  const input = raw.trim();
  if (!input) return null;

  // 1. Google Maps !3dLAT!4dLNG (exact pin coordinates in place URLs)
  const bangMatch = input.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (bangMatch) {
    const lat = Number(bangMatch[1]);
    const lng = Number(bangMatch[2]);
    if (isValidCoords(lat, lng)) return { lat, lng };
  }

  // 2. Google Maps @LAT,LNG
  const atMatch = input.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (isValidCoords(lat, lng)) return { lat, lng };
  }

  // 3. Query params ?q=LAT,LNG or &ll=LAT,LNG or center=LAT,LNG
  const queryMatch = input.match(
    /[?&](?:q|query|ll|center)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i
  );
  if (queryMatch) {
    const lat = Number(queryMatch[1]);
    const lng = Number(queryMatch[2]);
    if (isValidCoords(lat, lng)) return { lat, lng };
  }

  // 4. Plain "lat, lng" or "lat lng" (with optional degree symbols)
  const cleaned = input.replace(/°/g, "");
  const plainMatch = cleaned.match(
    /^\s*(-?\d+(?:\.\d+)?)\s*(?:,|\s+)\s*(-?\d+(?:\.\d+)?)\s*$/
  );
  if (plainMatch) {
    const lat = Number(plainMatch[1]);
    const lng = Number(plainMatch[2]);
    if (isValidCoords(lat, lng)) return { lat, lng };
  }

  return null;
}

export function isShortMapsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  return /^https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)\//i.test(
    trimmed
  );
}

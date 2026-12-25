import { Country } from "country-state-city";

const COUNTRY_NAME_ALIASES: Record<string, string> = {
  usa: "United States",
  "u.s.a.": "United States",
  us: "United States",
  uk: "United Kingdom",
  "u.k.": "United Kingdom",
  uae: "United Arab Emirates",
};

const countryCurrencyCache = new Map<string, string>();

export function getCurrencyForCountry(countryName?: string): string {
  const raw = (countryName ?? "").trim();
  if (!raw) return "USD";

  const lower = raw.toLowerCase();
  const cached = countryCurrencyCache.get(lower);
  if (cached) return cached;

  const target = (COUNTRY_NAME_ALIASES[lower] ?? raw).toLowerCase();
  const all = Country.getAllCountries();
  const match =
    all.find((c) => c.name.toLowerCase() === target) ??
    all.find((c) => c.isoCode.toLowerCase() === target);

  const code = match?.currency || "USD";
  countryCurrencyCache.set(lower, code);
  return code;
}

export function formatPrice(amount: number, countryName?: string): string {
  const currency = getCurrencyForCountry(countryName);
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `$${safeAmount.toFixed(2)}`;
  }
}

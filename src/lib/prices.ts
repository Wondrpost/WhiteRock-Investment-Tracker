// CoinGecko public API client with a 20-second in-memory cache.
// The cache lives on globalThis so it survives Next.js dev hot reloads and is
// shared by every request handled by the same server process.

import type { PriceQuote, PriceSnapshot } from "@/types/portfolio";

export const PRICE_CACHE_TTL_MS = 20_000;

const COINGECKO_MARKETS_URL = "https://api.coingecko.com/api/v3/coins/markets";
const REQUEST_TIMEOUT_MS = 8_000;
const MAX_IDS_PER_REQUEST = 250; // CoinGecko `per_page` upper limit
const SPARKLINE_POINTS = 42; // 168 hourly points → ~4h resolution
const COINGECKO_ID_PATTERN = /^[a-z0-9-]+$/;

interface CacheEntry {
  /** null = CoinGecko returned nothing for this id (negative cache). */
  quote: PriceQuote | null;
  fetchedAt: number;
}

type PriceGlobal = typeof globalThis & {
  __whiterockPriceCache?: Map<string, CacheEntry>;
  __whiterockPriceInflight?: Map<string, Promise<void>>;
};

const globalForPrices = globalThis as PriceGlobal;
const cache = (globalForPrices.__whiterockPriceCache ??= new Map<string, CacheEntry>());
const inflight = (globalForPrices.__whiterockPriceInflight ??= new Map<string, Promise<void>>());

/** CoinGecko ids are lowercase slugs, e.g. "bitcoin", "binancecoin", "pax-gold". */
export function isValidCoingeckoId(id: string): boolean {
  return COINGECKO_ID_PATTERN.test(id);
}

function normalizeIds(ids: readonly string[]): string[] {
  const unique = new Set<string>();
  for (const raw of ids) {
    const id = raw.trim().toLowerCase();
    if (COINGECKO_ID_PATTERN.test(id)) unique.add(id);
  }
  return [...unique].sort();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function downsample(values: number[], maxPoints: number): number[] {
  if (values.length <= maxPoints) return values;
  const step = (values.length - 1) / (maxPoints - 1);
  return Array.from({ length: maxPoints }, (_, i) => values[Math.round(i * step)]);
}

function parseSparkline(raw: unknown): number[] {
  if (!isRecord(raw) || !Array.isArray(raw.price)) return [];
  const points = raw.price.filter(
    (point): point is number => typeof point === "number" && Number.isFinite(point),
  );
  return downsample(points, SPARKLINE_POINTS);
}

/** Validates the untrusted CoinGecko payload and keeps only well-formed quotes. */
function parseMarkets(body: unknown): Map<string, PriceQuote> {
  if (!Array.isArray(body)) {
    throw new Error("Unexpected CoinGecko response shape");
  }
  const quotes = new Map<string, PriceQuote>();
  for (const item of body) {
    if (!isRecord(item) || typeof item.id !== "string") continue;
    const price = finiteOrNull(item.current_price);
    if (price === null || price <= 0) continue;
    quotes.set(item.id, {
      coingeckoId: item.id,
      priceIdr: price,
      change24hPct: finiteOrNull(item.price_change_percentage_24h),
      sparkline: parseSparkline(item.sparkline_in_7d),
      lastUpdated: typeof item.last_updated === "string" ? item.last_updated : null,
    });
  }
  return quotes;
}

async function fetchMarkets(ids: string[]): Promise<Map<string, PriceQuote>> {
  const params = new URLSearchParams({
    vs_currency: "idr",
    ids: ids.join(","),
    sparkline: "true",
    price_change_percentage: "24h",
    per_page: String(ids.length),
    page: "1",
  });

  const response = await fetch(`${COINGECKO_MARKETS_URL}?${params.toString()}`, {
    headers: { accept: "application/json" },
    cache: "no-store", // we cache ourselves; keep Next.js fetch cache out of the way
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(
      response.status === 429
        ? "CoinGecko rate limit reached (HTTP 429)"
        : `CoinGecko request failed (HTTP ${response.status})`,
    );
  }
  return parseMarkets(await response.json());
}

/** Fetches one batch and writes it to the cache. Concurrent identical batches share one request. */
function refreshBatch(ids: string[]): Promise<void> {
  const key = ids.join(",");
  const pending = inflight.get(key);
  if (pending) return pending;

  const request = fetchMarkets(ids)
    .then((quotes) => {
      const fetchedAt = Date.now();
      for (const id of ids) {
        cache.set(id, { quote: quotes.get(id) ?? null, fetchedAt });
      }
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, request);
  return request;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.name === "TimeoutError" ? "CoinGecko request timed out" : error.message;
  }
  return "Unknown CoinGecko error";
}

/**
 * Returns IDR quotes for the given CoinGecko ids.
 * Fresh cache entries (< 20s) are served without a network call. On upstream failure the
 * last known quotes are returned with `stale: true` instead of throwing, so callers can
 * fall back to manual prices for anything still missing.
 */
export async function getCryptoPrices(ids: readonly string[]): Promise<PriceSnapshot> {
  const wanted = normalizeIds(ids);
  if (wanted.length === 0) {
    return { quotes: {}, fetchedAt: null, stale: false, error: null };
  }

  const requestStartedAt = Date.now();
  const isFresh = (entry: CacheEntry | undefined): entry is CacheEntry =>
    entry !== undefined && requestStartedAt - entry.fetchedAt < PRICE_CACHE_TTL_MS;

  const missing = wanted.filter((id) => !isFresh(cache.get(id)));
  let error: string | null = null;

  if (missing.length > 0) {
    const batches: string[][] = [];
    for (let i = 0; i < missing.length; i += MAX_IDS_PER_REQUEST) {
      batches.push(missing.slice(i, i + MAX_IDS_PER_REQUEST));
    }
    const results = await Promise.allSettled(batches.map(refreshBatch));
    const failure = results.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    if (failure) {
      error = errorMessage(failure.reason);
      console.warn(`[prices] ${error}`);
    }
  }

  const quotes: Record<string, PriceQuote> = {};
  let oldestFetchedAt: number | null = null;
  let stale = false;

  for (const id of wanted) {
    const entry = cache.get(id);
    if (!entry) continue;
    // Entries refreshed during this call have fetchedAt >= requestStartedAt, so only
    // quotes whose refresh failed are reported as stale.
    if (!isFresh(entry)) stale = true;
    if (!entry.quote) continue;
    quotes[id] = entry.quote;
    oldestFetchedAt =
      oldestFetchedAt === null ? entry.fetchedAt : Math.min(oldestFetchedAt, entry.fetchedAt);
  }

  return {
    quotes,
    fetchedAt: oldestFetchedAt === null ? null : new Date(oldestFetchedAt).toISOString(),
    stale,
    error,
  };
}

// Pure portfolio math (no I/O): value, cost, P&L and allocation breakdowns.

import type {
  AllocationSlice,
  AssetCategory,
  Holding,
  HoldingWithMetrics,
  Portfolio,
  PortfolioSummary,
  PriceQuote,
  PriceSource,
} from "@/types/portfolio";

export const CATEGORY_LABELS: Record<AssetCategory, string> = {
  CRYPTO: "Crypto",
  STOCK: "Stocks",
  GOLD: "Gold",
};

function isPositiveNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function percentOf(part: number, whole: number): number {
  return whole > 0 ? (part / whole) * 100 : 0;
}

/** Unique CoinGecko ids referenced by the holdings, ready for `getCryptoPrices`. */
export function collectCoingeckoIds(holdings: readonly Holding[]): string[] {
  const ids = new Set<string>();
  for (const holding of holdings) {
    if (holding.coingeckoId) ids.add(holding.coingeckoId);
  }
  return [...ids];
}

/** Price priority: live CoinGecko quote → manual price → average buy price. */
export function resolveCurrentPrice(
  holding: Holding,
  quote: PriceQuote | undefined,
): { price: number; source: PriceSource } {
  if (holding.coingeckoId && quote && isPositiveNumber(quote.priceIdr)) {
    return { price: quote.priceIdr, source: "LIVE" };
  }
  if (isPositiveNumber(holding.manualPrice)) {
    return { price: holding.manualPrice, source: "MANUAL" };
  }
  return { price: holding.avgBuyPrice, source: "COST" };
}

function buildAllocation(
  entries: Iterable<[key: string, slice: { label: string; value: number }]>,
  totalValue: number,
): AllocationSlice[] {
  return [...entries]
    .map(([key, { label, value }]) => ({
      key,
      label,
      value,
      percentage: percentOf(value, totalValue),
    }))
    .sort((a, b) => b.value - a.value);
}

/**
 * Computes per-holding metrics, portfolio totals and allocation slices.
 * `quotes` is keyed by CoinGecko id (as returned by `getCryptoPrices`).
 */
export function buildPortfolio(
  holdings: readonly Holding[],
  quotes: Readonly<Record<string, PriceQuote>>,
): Portfolio {
  const priced = holdings.map((holding) => {
    const quote = holding.coingeckoId ? quotes[holding.coingeckoId] : undefined;
    const { price, source } = resolveCurrentPrice(holding, quote);
    const value = holding.quantity * price;
    const cost = holding.quantity * holding.avgBuyPrice;
    return {
      holding,
      price,
      source,
      value,
      cost,
      live: source === "LIVE" ? quote : undefined,
    };
  });

  const totalValue = priced.reduce((sum, item) => sum + item.value, 0);
  const totalCost = priced.reduce((sum, item) => sum + item.cost, 0);
  const totalPnl = totalValue - totalCost;

  // Holdings keep the caller's order; allocation slices below are sorted by value.
  const holdingsWithMetrics: HoldingWithMetrics[] = priced.map(
    ({ holding, price, source, value, cost, live }) => ({
      ...holding,
      currentPrice: price,
      priceSource: source,
      value,
      cost,
      pnl: value - cost,
      pnlPct: percentOf(value - cost, cost),
      allocationPct: percentOf(value, totalValue),
      change24hPct: live?.change24hPct ?? null,
      sparkline: live?.sparkline ?? [],
    }),
  );

  const byCategory = new Map<string, { label: string; value: number }>();
  const byAsset = new Map<string, { label: string; value: number }>();

  for (const item of holdingsWithMetrics) {
    const category = byCategory.get(item.category);
    if (category) category.value += item.value;
    else byCategory.set(item.category, { label: CATEGORY_LABELS[item.category], value: item.value });

    // Aggregate by ticker so duplicate lots of the same asset form one slice.
    const tickerKey = item.ticker.toUpperCase();
    const asset = byAsset.get(tickerKey);
    if (asset) asset.value += item.value;
    else byAsset.set(tickerKey, { label: item.name, value: item.value });
  }

  const summary: PortfolioSummary = {
    totalValue,
    totalCost,
    totalPnl,
    totalPnlPct: percentOf(totalPnl, totalCost),
    holdingsCount: holdings.length,
  };

  return {
    holdings: holdingsWithMetrics,
    summary,
    allocation: {
      byCategory: buildAllocation(byCategory, totalValue),
      byAsset: buildAllocation(byAsset, totalValue),
    },
  };
}

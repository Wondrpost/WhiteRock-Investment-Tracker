// Shared domain + API types. Safe to import from both server and client code.

export const ASSET_CATEGORIES = ["CRYPTO", "STOCK", "GOLD"] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export const DCA_FREQUENCIES = ["WEEKLY", "MONTHLY"] as const;
export type DcaFrequency = (typeof DCA_FREQUENCIES)[number];

/** Calendar date in `YYYY-MM-DD` format (interpreted in WIB / Asia/Jakarta). */
export type IsoDate = string;

// ---------------------------------------------------------------------------
// Holdings
// ---------------------------------------------------------------------------

export interface Holding {
  id: number;
  ticker: string;
  name: string;
  category: AssetCategory;
  coingeckoId: string | null;
  quantity: number;
  /** Average buy price per unit, in IDR. */
  avgBuyPrice: number;
  /** Manually maintained price per unit in IDR (stocks, gold, or crypto fallback). */
  manualPrice: number | null;
  /** ISO-8601 timestamp. */
  createdAt: string;
}

/** Where `currentPrice` came from: live CoinGecko quote, manual price, or avg buy price fallback. */
export type PriceSource = "LIVE" | "MANUAL" | "COST";

export interface HoldingWithMetrics extends Holding {
  currentPrice: number;
  priceSource: PriceSource;
  /** quantity × currentPrice (IDR). */
  value: number;
  /** quantity × avgBuyPrice (IDR). */
  cost: number;
  /** value − cost (IDR). */
  pnl: number;
  /** pnl / cost × 100. */
  pnlPct: number;
  /** Share of total portfolio value, 0–100. */
  allocationPct: number;
  /** 24h price change in percent; null when no live quote is available. */
  change24hPct: number | null;
  /** Downsampled 7-day price series for sparklines; empty when unavailable. */
  sparkline: number[];
}

// ---------------------------------------------------------------------------
// Portfolio aggregates
// ---------------------------------------------------------------------------

export interface PortfolioSummary {
  totalValue: number;
  totalCost: number;
  totalPnl: number;
  totalPnlPct: number;
  holdingsCount: number;
}

export interface AllocationSlice {
  /** Category code (By Category) or ticker (By Asset). */
  key: string;
  label: string;
  value: number;
  /** Share of total portfolio value, 0–100. */
  percentage: number;
}

export interface PortfolioAllocation {
  byCategory: AllocationSlice[];
  byAsset: AllocationSlice[];
}

export interface Portfolio {
  holdings: HoldingWithMetrics[];
  summary: PortfolioSummary;
  allocation: PortfolioAllocation;
}

// ---------------------------------------------------------------------------
// Prices
// ---------------------------------------------------------------------------

export interface PriceQuote {
  coingeckoId: string;
  priceIdr: number;
  change24hPct: number | null;
  sparkline: number[];
  /** CoinGecko `last_updated` timestamp (ISO-8601), if provided. */
  lastUpdated: string | null;
}

export interface PriceStatus {
  /** When the oldest quote in this snapshot was fetched from CoinGecko (ISO-8601). */
  fetchedAt: string | null;
  /** True when at least one quote is older than the cache TTL (upstream fetch failed). */
  stale: boolean;
  /** Last upstream error message, if the most recent refresh failed. */
  error: string | null;
}

export interface PriceSnapshot extends PriceStatus {
  /** Quotes keyed by CoinGecko id. Ids unknown to CoinGecko are omitted. */
  quotes: Record<string, PriceQuote>;
}

// ---------------------------------------------------------------------------
// DCA
// ---------------------------------------------------------------------------

export interface DcaPlan {
  id: number;
  holdingId: number;
  amountIdr: number;
  frequency: DcaFrequency;
  nextRunDate: IsoDate;
}

export interface DcaPurchaseResult {
  amountIdr: number;
  executionPrice: number;
  quantityBought: number;
  newQuantity: number;
  newAvgBuyPrice: number;
}

// ---------------------------------------------------------------------------
// HTTP API contract (snake_case JSON)
// ---------------------------------------------------------------------------

export interface HoldingDto {
  id: number;
  ticker: string;
  name: string;
  category: AssetCategory;
  coingecko_id: string | null;
  quantity: number;
  avg_buy_price: number;
  manual_price: number | null;
  created_at: string;
}

export interface HoldingWithMetricsDto extends HoldingDto {
  current_price: number;
  price_source: PriceSource;
  value: number;
  cost: number;
  pnl: number;
  pnl_pct: number;
  allocation_pct: number;
  change_24h_pct: number | null;
  sparkline: number[];
}

export interface PortfolioSummaryDto {
  total_value: number;
  total_cost: number;
  pnl: number;
  pnl_pct: number;
}

export interface DcaPlanDto {
  id: number;
  holding_id: number;
  amount_idr: number;
  frequency: DcaFrequency;
  next_run_date: IsoDate;
}

export interface DueDcaDto extends DcaPlanDto {
  ticker: string;
  name: string;
}

/** GET /api/portfolio */
export interface PortfolioResponse {
  /** Ordered by id ASC. */
  holdings: HoldingWithMetricsDto[];
  summary: PortfolioSummaryDto;
  allocation: {
    by_category: AllocationSlice[];
    by_asset: AllocationSlice[];
  };
  /** DCA plans with next_run_date <= today (WIB). */
  due_dca: DueDcaDto[];
  /** Epoch ms of the oldest live quote used; null when no live quote is available. */
  prices_updated_at: number | null;
  /** True when a live quote is older than the cache TTL or the last CoinGecko refresh failed. */
  prices_stale: boolean;
}

/** POST /api/holdings */
export interface CreateHoldingRequest {
  ticker: string;
  name: string;
  category: AssetCategory;
  /** Required for CRYPTO, ignored (stored as null) otherwise. */
  coingecko_id?: string | null;
  quantity: number;
  avg_buy_price: number;
  /** Required (> 0) for STOCK/GOLD, ignored (stored as null) for CRYPTO. */
  manual_price?: number | null;
}

/** PUT /api/holdings/[id] */
export interface UpdateHoldingRequest {
  quantity: number;
  avg_buy_price: number;
  /** Required (> 0) for STOCK/GOLD, ignored for CRYPTO. */
  manual_price?: number | null;
}

/** DELETE /api/holdings/[id] */
export interface DeleteHoldingResponse {
  id: number;
  deleted: true;
}

/** POST /api/dca */
export interface CreateDcaRequest {
  holding_id: number;
  amount_idr: number;
  frequency: DcaFrequency;
  /** Defaults to today (WIB). */
  next_run_date?: IsoDate;
}

/** POST /api/dca/[id]/execute */
export interface ExecuteDcaResponse {
  holding: HoldingDto;
  next_run_date: IsoDate;
  execution: {
    executed_on: IsoDate;
    amount_idr: number;
    price: number;
    price_source: Exclude<PriceSource, "COST">;
    quantity_bought: number;
  };
}

export interface ApiErrorResponse {
  error: string;
}

// ---------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------

/** Dashboard category filter shared by the sidebar, highlight cards and holdings table. */
export type CategoryFilter = "ALL" | AssetCategory;

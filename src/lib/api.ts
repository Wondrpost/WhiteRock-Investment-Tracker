// Shared helpers for route handlers: input validation, error → HTTP mapping, DTO serialization.

import { NextResponse } from "next/server";

import type {
  ApiErrorResponse,
  DcaPlan,
  DcaPlanDto,
  Holding,
  HoldingDto,
  HoldingWithMetrics,
  HoldingWithMetricsDto,
} from "@/types/portfolio";

const MAX_INT4 = 2_147_483_647; // PostgreSQL INTEGER / SERIAL upper bound

type JsonObject = Record<string, unknown>;

/** Expected client-facing failure; message is safe to return to the caller. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function jsonError(status: number, message: string): NextResponse<ApiErrorResponse> {
  return NextResponse.json({ error: message }, { status });
}

// ---------------------------------------------------------------------------
// Input parsing
// ---------------------------------------------------------------------------

export async function readJsonObject(request: Request): Promise<JsonObject> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, "Body harus berupa JSON yang valid");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HttpError(400, "Body harus berupa JSON object");
  }
  return body as JsonObject;
}

function isPositiveInt4(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1 && value <= MAX_INT4;
}

/** Parses a dynamic route segment such as `[id]`. */
export function parseIdParam(raw: string, label = "id"): number {
  const id = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  if (!isPositiveInt4(id)) {
    throw new HttpError(400, `${label} harus berupa bilangan bulat positif`);
  }
  return id;
}

export function requireString(body: JsonObject, field: string, maxLength: number): string {
  const value = body[field];
  if (typeof value !== "string" || value.trim() === "") {
    throw new HttpError(400, `${field} wajib diisi`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new HttpError(400, `${field} maksimal ${maxLength} karakter`);
  }
  return trimmed;
}

export function requirePositiveNumber(body: JsonObject, field: string): number {
  const value = body[field];
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new HttpError(400, `${field} harus berupa angka > 0`);
  }
  return value;
}

export function requirePositiveInteger(body: JsonObject, field: string): number {
  const value = body[field];
  if (typeof value !== "number" || !isPositiveInt4(value)) {
    throw new HttpError(400, `${field} harus berupa bilangan bulat positif`);
  }
  return value;
}

export function requireEnum<T extends string>(
  body: JsonObject,
  field: string,
  allowed: readonly T[],
): T {
  const value = body[field];
  const match = allowed.find((option) => option === value);
  if (match === undefined) {
    throw new HttpError(400, `${field} harus salah satu dari: ${allowed.join(", ")}`);
  }
  return match;
}

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

function errorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const { code } = error as { code: unknown };
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

// PostgreSQL SQLSTATEs / Node socket codes that mean "database unreachable or misconfigured".
const DB_UNAVAILABLE_CODES = new Set(["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "28P01", "3D000", "57P03"]);

/** Maps any thrown value to a JSON error response. Unexpected errors are logged, not leaked. */
export function handleRouteError(error: unknown, context: string): NextResponse<ApiErrorResponse> {
  if (error instanceof HttpError) {
    return jsonError(error.status, error.message);
  }

  const code = errorCode(error);
  switch (code) {
    case "23514": // check_violation
    case "23502": // not_null_violation
    case "22P02": // invalid_text_representation
      return jsonError(400, "Data tidak valid menurut constraint database");
    case "23503": // foreign_key_violation (referenced row deleted concurrently)
      return jsonError(404, "Data terkait tidak ditemukan");
  }

  console.error(`[api] ${context} failed:`, error);
  if (code !== undefined && DB_UNAVAILABLE_CODES.has(code)) {
    return jsonError(503, "Database tidak tersedia");
  }
  return jsonError(500, "Terjadi kesalahan pada server");
}

// ---------------------------------------------------------------------------
// DTO serialization (camelCase domain → snake_case JSON)
// ---------------------------------------------------------------------------

export function toHoldingDto(holding: Holding): HoldingDto {
  return {
    id: holding.id,
    ticker: holding.ticker,
    name: holding.name,
    category: holding.category,
    coingecko_id: holding.coingeckoId,
    quantity: holding.quantity,
    avg_buy_price: holding.avgBuyPrice,
    manual_price: holding.manualPrice,
    created_at: holding.createdAt,
  };
}

export function toHoldingWithMetricsDto(holding: HoldingWithMetrics): HoldingWithMetricsDto {
  return {
    ...toHoldingDto(holding),
    current_price: holding.currentPrice,
    price_source: holding.priceSource,
    value: holding.value,
    cost: holding.cost,
    pnl: holding.pnl,
    pnl_pct: holding.pnlPct,
    allocation_pct: holding.allocationPct,
    change_24h_pct: holding.change24hPct,
    sparkline: holding.sparkline,
  };
}

export function toDcaPlanDto(plan: DcaPlan): DcaPlanDto {
  return {
    id: plan.id,
    holding_id: plan.holdingId,
    amount_idr: plan.amountIdr,
    frequency: plan.frequency,
    next_run_date: plan.nextRunDate,
  };
}

// PostgreSQL access layer (server-only): pooled connection, lazy schema init and demo seed.

import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

import { addPeriod, todayWIB } from "@/lib/dca";
import { findCryptoPreset } from "@/lib/presets";
import type { AssetCategory, DcaFrequency, DcaPlan, Holding } from "@/types/portfolio";

// todayWIB lives in the client-safe dca module; re-exported so server code keeps importing it from here.
export { todayWIB };

// Arbitrary app-specific key; serializes schema init across processes (dev workers, build).
const INIT_LOCK_KEY = 74_201_337;

type DbGlobal = typeof globalThis & {
  __whiterockPgPool?: Pool;
  __whiterockDbInit?: Promise<void>;
};

const globalForDb = globalThis as DbGlobal;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS holdings (
  id SERIAL PRIMARY KEY,
  ticker TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('CRYPTO','STOCK','GOLD')),
  coingecko_id TEXT,
  quantity DOUBLE PRECISION NOT NULL CHECK (quantity > 0),
  avg_buy_price DOUBLE PRECISION NOT NULL CHECK (avg_buy_price > 0),
  manual_price DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dca_plans (
  id SERIAL PRIMARY KEY,
  holding_id INTEGER NOT NULL REFERENCES holdings(id) ON DELETE CASCADE,
  amount_idr DOUBLE PRECISION NOT NULL CHECK (amount_idr > 0),
  frequency TEXT NOT NULL CHECK (frequency IN ('WEEKLY','MONTHLY')),
  next_run_date TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS dca_plans_holding_id_idx ON dca_plans (holding_id);
`;

// ---------------------------------------------------------------------------
// Pool
// ---------------------------------------------------------------------------

export function getPool(): Pool {
  if (!globalForDb.__whiterockPgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set. Add it to .env.local.");
    }
    const pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
    // Without a listener, an error on an idle client would crash the Node process.
    pool.on("error", (error) => {
      console.error("[db] idle client error:", error.message);
    });
    globalForDb.__whiterockPgPool = pool;
  }
  return globalForDb.__whiterockPgPool;
}

/** Runs `fn` inside BEGIN/COMMIT on a dedicated client; rolls back on any error. */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------------------
// Schema init + seed
// ---------------------------------------------------------------------------

interface SeedHolding {
  ticker: string;
  name: string;
  category: AssetCategory;
  quantity: number;
  avgBuyPrice: number;
  manualPrice: number | null;
}

interface SeedDcaPlan {
  ticker: string;
  amountIdr: number;
  frequency: DcaFrequency;
}

const SEED_HOLDINGS: readonly SeedHolding[] = [
  { ticker: "BTC", name: "Bitcoin", category: "CRYPTO", quantity: 0.085, avgBuyPrice: 980_000_000, manualPrice: null },
  { ticker: "ETH", name: "Ethereum", category: "CRYPTO", quantity: 1.6, avgBuyPrice: 34_500_000, manualPrice: null },
  { ticker: "SOL", name: "Solana", category: "CRYPTO", quantity: 25, avgBuyPrice: 1_150_000, manualPrice: null },
  { ticker: "BBCA", name: "Bank Central Asia Tbk", category: "STOCK", quantity: 2_000, avgBuyPrice: 8_950, manualPrice: 9_425 },
  { ticker: "ANTAM", name: "Emas Antam (gram)", category: "GOLD", quantity: 25, avgBuyPrice: 1_850_000, manualPrice: 2_350_000 },
];

const SEED_DCA_PLANS: readonly SeedDcaPlan[] = [
  { ticker: "BTC", amountIdr: 500_000, frequency: "WEEKLY" },
  { ticker: "ETH", amountIdr: 1_000_000, frequency: "MONTHLY" },
];

/** Seeds demo data only when `holdings` is empty, so repeated runs never duplicate rows. */
async function seedIfEmpty(client: PoolClient): Promise<void> {
  const { rows } = await client.query<{ count: number }>(
    "SELECT COUNT(*)::int AS count FROM holdings",
  );
  if ((rows[0]?.count ?? 0) > 0) return;

  const idsByTicker = new Map<string, number>();
  for (const seed of SEED_HOLDINGS) {
    const coingeckoId = seed.category === "CRYPTO" ? (findCryptoPreset(seed.ticker)?.coingeckoId ?? null) : null;
    const inserted = await client.query<{ id: number }>(
      `INSERT INTO holdings (ticker, name, category, coingecko_id, quantity, avg_buy_price, manual_price)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [seed.ticker, seed.name, seed.category, coingeckoId, seed.quantity, seed.avgBuyPrice, seed.manualPrice],
    );
    idsByTicker.set(seed.ticker, inserted.rows[0].id);
  }

  const today = todayWIB();
  for (const plan of SEED_DCA_PLANS) {
    const holdingId = idsByTicker.get(plan.ticker);
    if (holdingId === undefined) continue;
    await client.query(
      `INSERT INTO dca_plans (holding_id, amount_idr, frequency, next_run_date)
       VALUES ($1, $2, $3, $4)`,
      [holdingId, plan.amountIdr, plan.frequency, addPeriod(today, plan.frequency)],
    );
  }
}

async function initializeDatabase(): Promise<void> {
  await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock($1)", [INIT_LOCK_KEY]);
    await client.query(SCHEMA_SQL);
    await seedIfEmpty(client);
  });
}

/**
 * Creates tables and seeds demo data once per process. Concurrent callers share the same
 * promise; a failed attempt is cleared so the next call retries.
 */
export function ensureDbInitialized(): Promise<void> {
  if (!globalForDb.__whiterockDbInit) {
    globalForDb.__whiterockDbInit = initializeDatabase().catch((error: unknown) => {
      globalForDb.__whiterockDbInit = undefined;
      throw error;
    });
  }
  return globalForDb.__whiterockDbInit;
}

/** Parameterized query that guarantees the schema exists first. */
export async function query<T extends QueryResultRow>(
  text: string,
  params: readonly unknown[] = [],
): Promise<QueryResult<T>> {
  await ensureDbInitialized();
  return getPool().query<T>(text, [...params]);
}

// ---------------------------------------------------------------------------
// Row mapping (snake_case DB rows → camelCase domain objects)
// ---------------------------------------------------------------------------

export type HoldingRow = {
  id: number;
  ticker: string;
  name: string;
  category: AssetCategory;
  coingecko_id: string | null;
  quantity: number;
  avg_buy_price: number;
  manual_price: number | null;
  created_at: Date;
};

export type DcaPlanRow = {
  id: number;
  holding_id: number;
  amount_idr: number;
  frequency: DcaFrequency;
  next_run_date: string;
};

export function mapHoldingRow(row: HoldingRow): Holding {
  return {
    id: row.id,
    ticker: row.ticker,
    name: row.name,
    category: row.category,
    coingeckoId: row.coingecko_id,
    quantity: row.quantity,
    avgBuyPrice: row.avg_buy_price,
    manualPrice: row.manual_price,
    createdAt: row.created_at.toISOString(),
  };
}

export function mapDcaPlanRow(row: DcaPlanRow): DcaPlan {
  return {
    id: row.id,
    holdingId: row.holding_id,
    amountIdr: row.amount_idr,
    frequency: row.frequency,
    nextRunDate: row.next_run_date,
  };
}

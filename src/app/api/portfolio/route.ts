import { NextResponse } from "next/server";

import { handleRouteError, toHoldingWithMetricsDto } from "@/lib/api";
import {
  ensureDbInitialized,
  mapHoldingRow,
  query,
  todayWIB,
  type DcaPlanRow,
  type HoldingRow,
} from "@/lib/db";
import { buildPortfolio, collectCoingeckoIds } from "@/lib/portfolio";
import { getCryptoPrices } from "@/lib/prices";
import type { ApiErrorResponse, PortfolioResponse } from "@/types/portfolio";

export const dynamic = "force-dynamic";

type DueDcaRow = DcaPlanRow & { ticker: string; name: string };

export async function GET(): Promise<NextResponse<PortfolioResponse | ApiErrorResponse>> {
  try {
    await ensureDbInitialized();
    const today = todayWIB();

    const [holdingsResult, dueResult] = await Promise.all([
      query<HoldingRow>(
        `SELECT id, ticker, name, category, coingecko_id, quantity, avg_buy_price, manual_price, created_at
         FROM holdings
         ORDER BY id ASC`,
      ),
      query<DueDcaRow>(
        `SELECT d.id, d.holding_id, d.amount_idr, d.frequency, d.next_run_date, h.ticker, h.name
         FROM dca_plans d
         JOIN holdings h ON h.id = d.holding_id
         WHERE d.next_run_date <= $1
         ORDER BY d.next_run_date ASC, d.id ASC`,
        [today],
      ),
    ]);

    const holdings = holdingsResult.rows.map(mapHoldingRow);
    const prices = await getCryptoPrices(collectCoingeckoIds(holdings));
    const portfolio = buildPortfolio(holdings, prices.quotes);

    const body: PortfolioResponse = {
      holdings: portfolio.holdings.map(toHoldingWithMetricsDto),
      summary: {
        total_value: portfolio.summary.totalValue,
        total_cost: portfolio.summary.totalCost,
        pnl: portfolio.summary.totalPnl,
        pnl_pct: portfolio.summary.totalPnlPct,
      },
      allocation: {
        by_category: portfolio.allocation.byCategory,
        by_asset: portfolio.allocation.byAsset,
      },
      due_dca: dueResult.rows.map((row) => ({
        id: row.id,
        holding_id: row.holding_id,
        ticker: row.ticker,
        name: row.name,
        amount_idr: row.amount_idr,
        frequency: row.frequency,
        next_run_date: row.next_run_date,
      })),
      prices_updated_at: prices.fetchedAt === null ? null : Date.parse(prices.fetchedAt),
      prices_stale: prices.stale || prices.error !== null,
    };

    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleRouteError(error, "GET /api/portfolio");
  }
}

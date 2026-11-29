import { NextResponse } from "next/server";

import { HttpError, handleRouteError, parseIdParam, toHoldingDto } from "@/lib/api";
import { applyDcaPurchase, nextRunDate } from "@/lib/dca";
import {
  ensureDbInitialized,
  getPool,
  mapHoldingRow,
  todayWIB,
  type DcaPlanRow,
  type HoldingRow,
} from "@/lib/db";
import { getCryptoPrices } from "@/lib/prices";
import type {
  ApiErrorResponse,
  AssetCategory,
  ExecuteDcaResponse,
  PriceSource,
} from "@/types/portfolio";

export const dynamic = "force-dynamic";

type LockedPlanRow = DcaPlanRow & {
  category: AssetCategory;
  coingecko_id: string | null;
  quantity: number;
  avg_buy_price: number;
  manual_price: number | null;
};

interface ExecutionPrice {
  price: number;
  source: Exclude<PriceSource, "COST">;
}

/** CRYPTO uses a fresh CoinGecko quote; STOCK/GOLD use the holding's manual price. */
async function resolveExecutionPrice(plan: LockedPlanRow): Promise<ExecutionPrice> {
  let candidate: ExecutionPrice | null = null;

  if (plan.category === "CRYPTO") {
    const coingeckoId = plan.coingecko_id?.trim().toLowerCase();
    if (!coingeckoId) {
      throw new HttpError(422, "Holding kripto tidak memiliki coingecko_id");
    }
    const snapshot = await getCryptoPrices([coingeckoId]);
    const quote = snapshot.quotes[coingeckoId];
    // A stale quote means the refresh failed; don't buy at an outdated price.
    if (quote && !snapshot.stale) {
      candidate = { price: quote.priceIdr, source: "LIVE" };
    } else {
      const reason = snapshot.error ? ` (${snapshot.error})` : "";
      throw new HttpError(422, `Harga live untuk ${coingeckoId} tidak tersedia${reason}`);
    }
  } else if (plan.manual_price !== null) {
    candidate = { price: plan.manual_price, source: "MANUAL" };
  }

  if (!candidate || !Number.isFinite(candidate.price) || candidate.price <= 0) {
    throw new HttpError(422, "Harga eksekusi tidak valid (harus > 0)");
  }
  return candidate;
}

async function executePlan(planId: number): Promise<ExecuteDcaResponse> {
  const client = await getPool().connect();
  let brokenConnection: Error | undefined;

  try {
    await client.query("BEGIN");

    // FOR UPDATE locks both the plan row and its holding row until COMMIT/ROLLBACK, so
    // concurrent executions of the same plan serialize and the second one hits the due guard.
    const { rows } = await client.query<LockedPlanRow>(
      `SELECT d.*, h.category, h.coingecko_id, h.quantity, h.avg_buy_price, h.manual_price
       FROM dca_plans d
       JOIN holdings h ON h.id = d.holding_id
       WHERE d.id = $1
       FOR UPDATE`,
      [planId],
    );
    const plan = rows[0];
    if (!plan) throw new HttpError(404, "DCA plan tidak ditemukan");

    const today = todayWIB();
    if (plan.next_run_date > today) {
      throw new HttpError(400, "DCA belum jatuh tempo atau sudah dieksekusi");
    }

    const { price, source } = await resolveExecutionPrice(plan);

    // newAvgBuyPrice is computed with calculateWeightedAverage() inside applyDcaPurchase().
    const purchase = applyDcaPurchase(
      { quantity: plan.quantity, avgBuyPrice: plan.avg_buy_price },
      plan.amount_idr,
      price,
    );

    const updated = await client.query<HoldingRow>(
      "UPDATE holdings SET quantity = $1, avg_buy_price = $2 WHERE id = $3 RETURNING *",
      [purchase.newQuantity, purchase.newAvgBuyPrice, plan.holding_id],
    );

    const newNextRunDate = nextRunDate(plan.next_run_date, plan.frequency, today);
    await client.query("UPDATE dca_plans SET next_run_date = $1 WHERE id = $2", [
      newNextRunDate,
      plan.id,
    ]);

    await client.query("COMMIT");

    return {
      holding: toHoldingDto(mapHoldingRow(updated.rows[0])),
      next_run_date: newNextRunDate,
      execution: {
        executed_on: today,
        amount_idr: plan.amount_idr,
        price,
        price_source: source,
        quantity_bought: purchase.quantityBought,
      },
    };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      // Connection is unusable; passing an error to release() destroys it instead of pooling it.
      brokenConnection =
        rollbackError instanceof Error ? rollbackError : new Error(String(rollbackError));
    }
    throw error;
  } finally {
    client.release(brokenConnection);
  }
}

export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/dca/[id]/execute">,
): Promise<NextResponse<ExecuteDcaResponse | ApiErrorResponse>> {
  try {
    const planId = parseIdParam((await ctx.params).id);
    await ensureDbInitialized();
    return NextResponse.json(await executePlan(planId));
  } catch (error) {
    return handleRouteError(error, "POST /api/dca/[id]/execute");
  }
}

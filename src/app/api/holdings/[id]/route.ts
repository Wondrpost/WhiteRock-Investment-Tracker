import { NextResponse } from "next/server";

import {
  HttpError,
  handleRouteError,
  parseIdParam,
  readJsonObject,
  requirePositiveNumber,
  toHoldingDto,
} from "@/lib/api";
import { mapHoldingRow, query, type HoldingRow } from "@/lib/db";
import type {
  ApiErrorResponse,
  AssetCategory,
  DeleteHoldingResponse,
  HoldingDto,
} from "@/types/portfolio";

export const dynamic = "force-dynamic";

const NOT_FOUND = "Holding tidak ditemukan";

export async function PUT(
  request: Request,
  ctx: RouteContext<"/api/holdings/[id]">,
): Promise<NextResponse<HoldingDto | ApiErrorResponse>> {
  try {
    const id = parseIdParam((await ctx.params).id);
    const body = await readJsonObject(request);
    const quantity = requirePositiveNumber(body, "quantity");
    const avgBuyPrice = requirePositiveNumber(body, "avg_buy_price");

    // Category decides whether manual_price is required (STOCK/GOLD) or forced to null (CRYPTO).
    const existing = await query<{ category: AssetCategory }>(
      "SELECT category FROM holdings WHERE id = $1",
      [id],
    );
    const current = existing.rows[0];
    if (!current) throw new HttpError(404, NOT_FOUND);

    const manualPrice =
      current.category === "CRYPTO" ? null : requirePositiveNumber(body, "manual_price");

    const { rows } = await query<HoldingRow>(
      `UPDATE holdings
       SET quantity = $1, avg_buy_price = $2, manual_price = $3
       WHERE id = $4
       RETURNING *`,
      [quantity, avgBuyPrice, manualPrice, id],
    );
    // Row can disappear between the SELECT and UPDATE if deleted concurrently.
    if (!rows[0]) throw new HttpError(404, NOT_FOUND);

    return NextResponse.json(toHoldingDto(mapHoldingRow(rows[0])));
  } catch (error) {
    return handleRouteError(error, "PUT /api/holdings/[id]");
  }
}

export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/holdings/[id]">,
): Promise<NextResponse<DeleteHoldingResponse | ApiErrorResponse>> {
  try {
    const id = parseIdParam((await ctx.params).id);

    // Related dca_plans rows are removed by ON DELETE CASCADE.
    const { rowCount } = await query("DELETE FROM holdings WHERE id = $1", [id]);
    if (!rowCount) throw new HttpError(404, NOT_FOUND);

    return NextResponse.json({ id, deleted: true });
  } catch (error) {
    return handleRouteError(error, "DELETE /api/holdings/[id]");
  }
}

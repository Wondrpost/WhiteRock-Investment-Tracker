import { NextResponse } from "next/server";

import {
  HttpError,
  handleRouteError,
  readJsonObject,
  requireEnum,
  requirePositiveNumber,
  requireString,
  toHoldingDto,
} from "@/lib/api";
import { mapHoldingRow, query, type HoldingRow } from "@/lib/db";
import { isValidCoingeckoId } from "@/lib/prices";
import { ASSET_CATEGORIES, type ApiErrorResponse, type HoldingDto } from "@/types/portfolio";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse<HoldingDto | ApiErrorResponse>> {
  try {
    const body = await readJsonObject(request);

    const ticker = requireString(body, "ticker", 20).toUpperCase();
    const name = requireString(body, "name", 100);
    const category = requireEnum(body, "category", ASSET_CATEGORIES);
    const quantity = requirePositiveNumber(body, "quantity");
    const avgBuyPrice = requirePositiveNumber(body, "avg_buy_price");

    let coingeckoId: string | null = null;
    let manualPrice: number | null = null;
    if (category === "CRYPTO") {
      coingeckoId = requireString(body, "coingecko_id", 100).toLowerCase();
      if (!isValidCoingeckoId(coingeckoId)) {
        throw new HttpError(400, "coingecko_id hanya boleh berisi huruf kecil, angka, dan tanda '-'");
      }
    } else {
      manualPrice = requirePositiveNumber(body, "manual_price");
    }

    const { rows } = await query<HoldingRow>(
      `INSERT INTO holdings (ticker, name, category, coingecko_id, quantity, avg_buy_price, manual_price)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [ticker, name, category, coingeckoId, quantity, avgBuyPrice, manualPrice],
    );

    return NextResponse.json(toHoldingDto(mapHoldingRow(rows[0])), { status: 201 });
  } catch (error) {
    return handleRouteError(error, "POST /api/holdings");
  }
}

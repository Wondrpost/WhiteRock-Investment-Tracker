import { NextResponse } from "next/server";

import {
  HttpError,
  handleRouteError,
  readJsonObject,
  requireEnum,
  requirePositiveInteger,
  requirePositiveNumber,
  toDcaPlanDto,
} from "@/lib/api";
import { isValidIsoDate } from "@/lib/dca";
import { mapDcaPlanRow, query, todayWIB, type DcaPlanRow } from "@/lib/db";
import { DCA_FREQUENCIES, type ApiErrorResponse, type DcaPlanDto } from "@/types/portfolio";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse<DcaPlanDto | ApiErrorResponse>> {
  try {
    const body = await readJsonObject(request);

    const holdingId = requirePositiveInteger(body, "holding_id");
    const amountIdr = requirePositiveNumber(body, "amount_idr");
    const frequency = requireEnum(body, "frequency", DCA_FREQUENCIES);

    const rawDate = body.next_run_date;
    let nextRunDate: string;
    if (rawDate === undefined || rawDate === null || rawDate === "") {
      nextRunDate = todayWIB();
    } else if (typeof rawDate === "string" && isValidIsoDate(rawDate)) {
      nextRunDate = rawDate;
    } else {
      throw new HttpError(400, "next_run_date harus berformat YYYY-MM-DD");
    }

    const holding = await query("SELECT 1 FROM holdings WHERE id = $1", [holdingId]);
    if (!holding.rowCount) {
      throw new HttpError(404, `Holding dengan id ${holdingId} tidak ditemukan`);
    }

    // The FK still guards against a concurrent delete (mapped to 404 by handleRouteError).
    const { rows } = await query<DcaPlanRow>(
      `INSERT INTO dca_plans (holding_id, amount_idr, frequency, next_run_date)
       VALUES ($1, $2, $3, $4)
       RETURNING id, holding_id, amount_idr, frequency, next_run_date`,
      [holdingId, amountIdr, frequency, nextRunDate],
    );

    return NextResponse.json(toDcaPlanDto(mapDcaPlanRow(rows[0])), { status: 201 });
  } catch (error) {
    return handleRouteError(error, "POST /api/dca");
  }
}

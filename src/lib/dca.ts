// Pure DCA helpers (no I/O). All date math runs on UTC calendar fields so the
// result never depends on the server's local timezone.

import type { DcaFrequency, DcaPurchaseResult, Holding, IsoDate } from "@/types/portfolio";

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000; // Asia/Jakarta, UTC+7, no DST

/** Today's calendar date in WIB (Asia/Jakarta) as `YYYY-MM-DD`, independent of server/browser TZ. */
export function todayWIB(now: Date = new Date()): IsoDate {
  return new Date(now.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

interface DateParts {
  year: number;
  month: number; // 1–12
  day: number; // 1–31
}

function parseIsoDate(date: IsoDate): DateParts {
  const match = ISO_DATE_PATTERN.exec(date);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const probe = new Date(Date.UTC(year, month - 1, day));
    // Rejects overflow dates such as 2026-02-30 and years Date.UTC maps to 19xx.
    if (
      year >= 1000 &&
      probe.getUTCFullYear() === year &&
      probe.getUTCMonth() === month - 1 &&
      probe.getUTCDate() === day
    ) {
      return { year, month, day };
    }
  }
  throw new RangeError(`Invalid date "${date}", expected YYYY-MM-DD`);
}

function formatUtcDate(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

function daysInMonth(year: number, monthIndex: number): number {
  // Day 0 of the next month is the last day of `monthIndex`. Date.UTC normalizes overflowing months.
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function isValidIsoDate(date: string): boolean {
  try {
    parseIsoDate(date);
    return true;
  } catch {
    return false;
  }
}

/**
 * Moves `date` forward by `count` periods.
 * WEEKLY adds 7 days per period. MONTHLY keeps the day of month and clamps it to the
 * last day of shorter months (2026-01-31 + 1 month → 2026-02-28).
 */
export function addPeriod(date: IsoDate, frequency: DcaFrequency, count = 1): IsoDate {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError(`Period count must be a non-negative integer, got ${count}`);
  }
  const { year, month, day } = parseIsoDate(date);

  if (frequency === "WEEKLY") {
    return formatUtcDate(new Date(Date.UTC(year, month - 1, day + 7 * count)));
  }

  const targetMonthIndex = month - 1 + count;
  const clampedDay = Math.min(day, daysInMonth(year, targetMonthIndex));
  return formatUtcDate(new Date(Date.UTC(year, targetMonthIndex, clampedDay)));
}

/**
 * Next scheduled run strictly after `today`, stepping whole periods from `anchor`
 * (at least one period). Use after executing the run scheduled on `anchor`; missed
 * periods are skipped rather than replayed.
 *
 * Steps are computed from the anchor (anchor + k periods), not chained, so monthly
 * plans anchored on the 31st land on the 31st again after a short month.
 */
export function nextRunDate(anchor: IsoDate, frequency: DcaFrequency, today: IsoDate): IsoDate {
  const from = parseIsoDate(anchor);
  const to = parseIsoDate(today);

  // Lower-bound estimate of k, then step forward until the date passes `today`.
  let k = 1;
  if (frequency === "WEEKLY") {
    const diffDays = Math.round(
      (Date.UTC(to.year, to.month - 1, to.day) - Date.UTC(from.year, from.month - 1, from.day)) /
        MS_PER_DAY,
    );
    if (diffDays >= 0) k = Math.floor(diffDays / 7) + 1;
  } else {
    k = Math.max(1, (to.year - from.year) * 12 + (to.month - from.month));
  }

  let next = addPeriod(anchor, frequency, k);
  while (next <= today) {
    k += 1;
    next = addPeriod(anchor, frequency, k);
  }
  return next;
}

/** A plan is due when its next run date is today or earlier. */
export function isDcaDue(nextRun: IsoDate, today: IsoDate): boolean {
  return nextRun <= today;
}

function assertPositive(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive number, got ${value}`);
  }
}

/** Weighted average cost after adding `addedQuantity` units bought at `addedPrice`. */
export function calculateWeightedAverage(
  currentQuantity: number,
  currentAvgPrice: number,
  addedQuantity: number,
  addedPrice: number,
): number {
  const totalQuantity = currentQuantity + addedQuantity;
  if (!Number.isFinite(totalQuantity) || totalQuantity <= 0) {
    throw new RangeError("Total quantity must be positive to compute a weighted average");
  }
  return (currentQuantity * currentAvgPrice + addedQuantity * addedPrice) / totalQuantity;
}

/** Simulates one DCA buy of `amountIdr` at `price` against an existing position. */
export function applyDcaPurchase(
  position: Pick<Holding, "quantity" | "avgBuyPrice">,
  amountIdr: number,
  price: number,
): DcaPurchaseResult {
  assertPositive(amountIdr, "DCA amount");
  assertPositive(price, "Execution price");

  const quantityBought = amountIdr / price;
  return {
    amountIdr,
    executionPrice: price,
    quantityBought,
    newQuantity: position.quantity + quantityBought,
    newAvgBuyPrice: calculateWeightedAverage(
      position.quantity,
      position.avgBuyPrice,
      quantityBought,
      price,
    ),
  };
}

// Display formatting (id-ID locale). Formatters are created once; Intl construction is costly.

import type { AssetCategory, DcaFrequency } from "@/types/portfolio";

const idr = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const idrSigned = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
});

// Small unit prices (e.g. low-priced crypto) keep 2–4 decimals so they don't round to Rp 0.
const idrSmall = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const idrTiny = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

const percentSigned = new Intl.NumberFormat("id-ID", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});

const percentPlain = new Intl.NumberFormat("id-ID", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const integer = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const decimal2 = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const decimal4 = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 4 });
const decimal8 = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 8 });

const timeWib = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const dateLong = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC", // IsoDate strings are calendar dates; format them without TZ shifts
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Totals, values, P&L: whole Rupiah. */
export function formatIDR(value: number): string {
  return idr.format(value);
}

/** Signed whole Rupiah for P&L, e.g. "+Rp 1.250.000" / "-Rp 300.000". */
export function formatSignedIDR(value: number): string {
  return idrSigned.format(value);
}

/** Unit price: whole Rupiah from Rp 1.000 up, 2 decimals below Rp 1.000, up to 4 below Rp 1. */
export function formatUnitPrice(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000) return idr.format(value);
  if (abs >= 1) return idrSmall.format(value);
  return idrTiny.format(value);
}

/** `pct` is already in percent units (6.67 → "+6,67%"). */
export function formatSignedPct(pct: number): string {
  return percentSigned.format(pct / 100);
}

export function formatSharePct(pct: number): string {
  return percentPlain.format(pct / 100);
}

export function formatQuantity(quantity: number, category: AssetCategory): string {
  switch (category) {
    case "STOCK": {
      const lots = quantity / 100;
      return `${integer.format(quantity)} lbr (${decimal2.format(lots)} lot)`;
    }
    case "GOLD":
      return `${decimal4.format(quantity)} gr`;
    case "CRYPTO":
      return decimal8.format(quantity);
  }
}

/** "21:40:12 WIB" from epoch ms. */
export function formatSyncTime(epochMs: number | null): string {
  return epochMs === null ? "—" : `${timeWib.format(new Date(epochMs))} WIB`;
}

/** "5 Des 2026" from "2026-12-05". */
export function formatIsoDate(isoDate: string): string {
  const parsed = Date.parse(`${isoDate}T00:00:00Z`);
  return Number.isNaN(parsed) ? isoDate : dateLong.format(new Date(parsed));
}

export function formatFrequency(frequency: DcaFrequency): string {
  return frequency === "WEEKLY" ? "Mingguan" : "Bulanan";
}

/** Emerald for gains, rose for losses, neutral at exactly zero (one shade lighter in dark mode). */
export function pnlTone(value: number): string {
  if (value > 0) return "text-emerald-600 dark:text-emerald-500";
  if (value < 0) return "text-rose-600 dark:text-rose-500";
  return "text-neutral-500 dark:text-neutral-400";
}

"use client";

import { Minus, TrendingDown, TrendingUp } from "lucide-react";

import { cardClass, textMuted } from "@/components/ui";
import { formatSignedIDR, formatSignedPct, pnlTone } from "@/lib/format";
import type { PortfolioSummaryDto } from "@/types/portfolio";

// Purely decorative bar heights (%), echoing the reference's mini bar motif.
const DECORATIVE_BARS = [46, 72, 54, 86, 100];

interface SummaryCardsProps {
  summary: PortfolioSummaryDto;
}

/** "Net Unrealized P&L" highlight card. */
export default function SummaryCards({ summary }: SummaryCardsProps) {
  const tone = pnlTone(summary.pnl);
  const Icon = summary.pnl > 0 ? TrendingUp : summary.pnl < 0 ? TrendingDown : Minus;
  const accentBar =
    summary.pnl > 0
      ? "bg-emerald-600 dark:bg-emerald-500"
      : summary.pnl < 0
        ? "bg-rose-600 dark:bg-rose-500"
        : "bg-neutral-900 dark:bg-neutral-100";

  return (
    <section aria-labelledby="pnl-heading" className={`${cardClass} flex items-center justify-between gap-3 p-5`}>
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-neutral-100 dark:bg-neutral-800">
          <Icon size={20} aria-hidden className={tone} />
        </span>
        <div className="min-w-0">
          <h2 id="pnl-heading" className={`text-xs ${textMuted}`}>
            Total Unrealized P&amp;L
          </h2>
          <p
            className={`truncate font-semibold tracking-tight ${tone} ${
              // Hundreds of millions and up ("-Rp 543.281.650") step down to fit the 4-col card.
              formatSignedIDR(summary.pnl).length > 14 ? "text-lg" : "text-xl"
            }`}
          >
            {formatSignedIDR(summary.pnl)}
          </p>
          <p className={`text-xs font-medium ${tone}`}>
            {formatSignedPct(summary.pnl_pct)}{" "}
            <span className="font-normal text-neutral-400 dark:text-neutral-500">vs cost basis</span>
          </p>
        </div>
      </div>
      <div aria-hidden className="flex h-12 shrink-0 items-end gap-1">
        {DECORATIVE_BARS.map((height, index) => (
          <span
            key={index}
            className={`w-1.5 rounded-sm ${
              index === DECORATIVE_BARS.length - 1 ? accentBar : "bg-neutral-200 dark:bg-neutral-800"
            }`}
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
    </section>
  );
}

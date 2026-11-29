"use client";

import { useState, type ReactNode } from "react";
import { Pie, PieChart } from "recharts";

import { cardClass, SegmentedControl, textMuted } from "@/components/ui";
import {
  formatIDR,
  formatSharePct,
  formatSignedPct,
  formatSyncTime,
  pnlTone,
} from "@/lib/format";
import type { AllocationSlice, HoldingWithMetricsDto, PortfolioResponse } from "@/types/portfolio";

// Light: #171717 → #d4d4d4. Dark: inverted (#fafafa → #525252) so slices stay visible on the
// neutral-900 card. Values live in globals.css; the SVG picks up the theme without a re-render.
const PALETTE = [
  "var(--wr-slice-1)",
  "var(--wr-slice-2)",
  "var(--wr-slice-3)",
  "var(--wr-slice-4)",
  "var(--wr-slice-5)",
] as const;
const CHART_SIZE = 200;

type Mode = "category" | "asset";

interface DonutSlice {
  key: string;
  label: string;
  value: number;
  percentage: number;
  fill: string;
}

/** Keeps every slice a distinct shade: beyond 5 slices the tail is merged into "Lainnya". */
function toDonutSlices(slices: readonly AllocationSlice[]): DonutSlice[] {
  const visible = slices.filter((slice) => slice.value > 0);
  const head =
    visible.length > PALETTE.length ? visible.slice(0, PALETTE.length - 1) : visible;
  const tail = visible.length > PALETTE.length ? visible.slice(PALETTE.length - 1) : [];

  const merged: AllocationSlice[] = tail.length
    ? [
        ...head,
        {
          key: "__others",
          label: `Lainnya (${tail.length})`,
          value: tail.reduce((sum, slice) => sum + slice.value, 0),
          percentage: tail.reduce((sum, slice) => sum + slice.percentage, 0),
        },
      ]
    : head;

  return merged.map((slice, index) => ({ ...slice, fill: PALETTE[index] }));
}

function topPerformer(holdings: readonly HoldingWithMetricsDto[]): HoldingWithMetricsDto | null {
  return holdings.reduce<HoldingWithMetricsDto | null>(
    (best, holding) => (best === null || holding.pnl_pct > best.pnl_pct ? holding : best),
    null,
  );
}

interface AllocationDonutProps {
  data: PortfolioResponse;
}

export default function AllocationDonut({ data }: AllocationDonutProps) {
  const [mode, setMode] = useState<Mode>("category");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const slices = toDonutSlices(
    mode === "category" ? data.allocation.by_category : data.allocation.by_asset,
  );
  const active = activeIndex !== null ? slices[activeIndex] : undefined;
  const best = topPerformer(data.holdings);

  const details: { label: string; value: ReactNode }[] = [
    { label: "Total Portfolio Value", value: formatIDR(data.summary.total_value) },
    { label: "Total Cost Basis", value: formatIDR(data.summary.total_cost) },
    {
      label: "Top Performer",
      value: best ? (
        <span>
          {best.ticker}{" "}
          <span className={pnlTone(best.pnl_pct)}>{formatSignedPct(best.pnl_pct)}</span>
        </span>
      ) : (
        "—"
      ),
    },
    { label: "Active Assets", value: `${data.holdings.length} aset` },
    { label: "Last Price Sync", value: formatSyncTime(data.prices_updated_at) },
  ];

  return (
    <section aria-labelledby="allocation-heading" className={`${cardClass} p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="allocation-heading" className="text-base font-semibold tracking-tight">
          Portfolio Details &amp; Allocation
        </h2>
        <SegmentedControl
          ariaLabel="Mode alokasi"
          value={mode}
          onChange={(next) => {
            setMode(next);
            setActiveIndex(null);
          }}
          options={[
            { value: "category", label: "By Category" },
            { value: "asset", label: "By Asset" },
          ]}
        />
      </div>

      <div className="relative mx-auto mt-4" style={{ width: CHART_SIZE, height: CHART_SIZE }}>
        <PieChart width={CHART_SIZE} height={CHART_SIZE} accessibilityLayer={false}>
          <Pie
            data={slices}
            dataKey="value"
            nameKey="label"
            innerRadius={66}
            outerRadius={94}
            paddingAngle={slices.length > 1 ? 2 : 0}
            startAngle={90}
            endAngle={-270}
            stroke="var(--wr-chart-gap)"
            strokeWidth={2}
            isAnimationActive={false}
            onMouseEnter={(_, index) => setActiveIndex(index)}
            onMouseLeave={() => setActiveIndex(null)}
          />
        </PieChart>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="max-w-[120px] truncate text-[11px] uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
            {active ? active.label : mode === "category" ? `${slices.length} Kategori` : `${slices.length} Aset`}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            {active ? formatSharePct(active.percentage) : formatIDR(data.summary.total_value)}
          </p>
        </div>
      </div>

      <ul className="mt-4 space-y-1.5">
        {slices.map((slice, index) => (
          <li
            key={slice.key}
            onMouseEnter={() => setActiveIndex(index)}
            onMouseLeave={() => setActiveIndex(null)}
            className={`flex items-center justify-between gap-3 rounded-lg px-2 py-1 text-sm transition ${
              activeIndex === index ? "bg-neutral-50 dark:bg-neutral-800/60" : ""
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="size-2.5 shrink-0 rounded-sm ring-1 ring-black/5 dark:ring-white/10"
                style={{ backgroundColor: slice.fill }}
              />
              <span className="truncate text-neutral-700 dark:text-neutral-300">{slice.label}</span>
            </span>
            <span className="flex shrink-0 items-baseline gap-2">
              <span className="text-xs text-neutral-400 dark:text-neutral-500">{formatIDR(slice.value)}</span>
              <span className="w-12 text-right font-medium text-neutral-900 dark:text-neutral-100">
                {formatSharePct(slice.percentage)}
              </span>
            </span>
          </li>
        ))}
      </ul>

      <dl className="mt-5 divide-y divide-neutral-100 border-t border-neutral-100 dark:divide-neutral-800 dark:border-neutral-800">
        {details.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <dt className={textMuted}>{row.label}</dt>
            <dd className="text-right font-semibold text-neutral-900 dark:text-neutral-100">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

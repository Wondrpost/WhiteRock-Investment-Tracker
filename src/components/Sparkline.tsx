"use client";

import { useId } from "react";
import { Area, AreaChart, YAxis } from "recharts";

// CSS variables (globals.css) so the line switches shade with the theme without re-rendering.
const GAIN = "var(--wr-gain)"; // emerald-600 light / emerald-500 dark
const LOSS = "var(--wr-loss)"; // rose-600 light / rose-500 dark

interface SparklineProps {
  data: number[];
  /** Colors the line by position P&L: green when profitable, red when losing. */
  positive: boolean;
  width?: number;
  height?: number;
}

export default function Sparkline({ data, positive, width = 112, height = 44 }: SparklineProps) {
  // useId output may contain characters that break `url(#id)` references.
  const gradientId = `spark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  if (data.length < 2) {
    // Manual-priced assets (stocks, gold) have no price history to plot.
    return (
      <div
        aria-hidden
        style={{ width, height }}
        className="flex shrink-0 flex-col items-center justify-center gap-1.5"
      >
        <span className="h-px w-full border-t border-dashed border-neutral-300 dark:border-neutral-700" />
        <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
          Manual price
        </span>
      </div>
    );
  }

  const color = positive ? GAIN : LOSS;
  const points = data.map((value, index) => ({ index, value }));

  return (
    <div aria-hidden className="shrink-0" style={{ width, height }}>
      <AreaChart
        width={width}
        height={height}
        data={points}
        margin={{ top: 2, right: 0, bottom: 0, left: 0 }}
        accessibilityLayer={false}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.28} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <YAxis hide domain={["dataMin", "dataMax"]} />
        <Area
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={1.5}
          fill={`url(#${gradientId})`}
          dot={false}
          activeDot={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </div>
  );
}

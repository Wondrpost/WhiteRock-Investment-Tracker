// Shared presentational primitives (no hooks). Not marked "use client" so the class-name
// constants stay plain strings even if imported from a Server Component.

import { Coins, Gem, Landmark, LoaderCircle, type LucideProps } from "lucide-react";
import type { ReactNode } from "react";

import type { AssetCategory } from "@/types/portfolio";

// Shared class recipes so every surface follows the same monochrome system in both themes.
export const cardClass =
  "rounded-2xl border border-neutral-200/80 bg-white dark:border-neutral-800 dark:bg-neutral-900";

export const textMuted = "text-neutral-500 dark:text-neutral-400";

/** Black-on-light chip that inverts to light-on-dark in dark mode. */
export const invertedChip = "bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900";

export const btnPrimary =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-neutral-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white dark:focus-visible:outline-neutral-100";

export const btnSecondary =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-sm font-medium text-neutral-900 transition hover:border-neutral-300 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:border-neutral-700 dark:hover:bg-neutral-800 dark:focus-visible:outline-neutral-100";

export const btnIcon =
  "inline-flex size-8 items-center justify-center rounded-lg text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-neutral-900 disabled:cursor-not-allowed disabled:opacity-40 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100 dark:focus-visible:outline-neutral-100";

export const inputClass =
  "w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 transition focus:border-neutral-400 focus:outline-none focus:ring-4 focus:ring-neutral-900/5 disabled:bg-neutral-50 disabled:text-neutral-500 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-600 dark:focus:border-neutral-600 dark:focus:ring-white/5 dark:disabled:bg-neutral-900";

export const alertClass =
  "flex items-start gap-2 rounded-xl border border-neutral-300 bg-neutral-100 px-3 py-2.5 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100";

export const sectionLabel =
  "text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400 dark:text-neutral-500";

const CATEGORY_ICONS = { CRYPTO: Coins, STOCK: Landmark, GOLD: Gem } as const;

export function CategoryIcon({ category, ...props }: { category: AssetCategory } & LucideProps) {
  const Icon = CATEGORY_ICONS[category];
  return <Icon aria-hidden {...props} />;
}

export function Spinner({ size = 14, className = "" }: { size?: number; className?: string }) {
  return <LoaderCircle aria-hidden size={size} className={`animate-spin ${className}`} />;
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/** Pill-style single-select (timeframe-pill look from the reference). */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  stretch = false,
}: {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  stretch?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`${stretch ? "flex w-full" : "inline-flex"} rounded-xl bg-neutral-100 p-1 dark:bg-neutral-950`}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={`${stretch ? "flex-1" : ""} inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-neutral-100 ${
              selected
                ? "bg-white text-neutral-900 shadow-sm ring-1 ring-neutral-200/80 dark:bg-neutral-800 dark:text-neutral-100 dark:ring-neutral-700"
                : "text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
            }`}
          >
            {option.label}
            {option.count !== undefined && (
              <span className="text-neutral-400 dark:text-neutral-500">{option.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
        {label}
      </label>
      {children}
      {hint && <p className={`text-xs ${textMuted}`}>{hint}</p>}
    </div>
  );
}

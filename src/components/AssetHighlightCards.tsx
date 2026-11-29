"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import Sparkline from "@/components/Sparkline";
import { cardClass, CategoryIcon, invertedChip, textMuted } from "@/components/ui";
import { formatIDR, formatSignedPct, pnlTone } from "@/lib/format";
import type { HoldingWithMetricsDto } from "@/types/portfolio";

const railButton =
  "grid size-8 place-items-center rounded-full border border-neutral-200 bg-white text-neutral-700 transition hover:border-neutral-300 disabled:opacity-40 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-neutral-700";

interface AssetHighlightCardsProps {
  holdings: HoldingWithMetricsDto[];
}

export default function AssetHighlightCards({ holdings }: AssetHighlightCardsProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const [canScroll, setCanScroll] = useState({ left: false, right: false });
  const cards = [...holdings].sort((a, b) => b.value - a.value);

  const updateScrollState = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    setCanScroll({
      left: rail.scrollLeft > 4,
      right: rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    updateScrollState();
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [updateScrollState, cards.length]);

  const scrollByPage = (direction: 1 | -1) => {
    const rail = railRef.current;
    rail?.scrollBy({ left: direction * rail.clientWidth * 0.9, behavior: "smooth" });
  };

  return (
    <section id="overview" aria-labelledby="highlight-heading" className="scroll-mt-24 space-y-3">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="highlight-heading" className="text-lg font-semibold tracking-tight">
            Your Asset Portfolio
          </h2>
          <p className={`text-xs ${textMuted}`}>{cards.length} posisi · diurutkan berdasarkan nilai</p>
        </div>
        <div className="hidden gap-1.5 md:flex">
          <button
            type="button"
            onClick={() => scrollByPage(-1)}
            disabled={!canScroll.left}
            aria-label="Geser ke kiri"
            className={railButton}
          >
            <ChevronLeft size={16} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => scrollByPage(1)}
            disabled={!canScroll.right}
            aria-label="Geser ke kanan"
            className={railButton}
          >
            <ChevronRight size={16} aria-hidden />
          </button>
        </div>
      </div>

      {cards.length === 0 ? (
        <div className={`${cardClass} px-5 py-8 text-center text-sm ${textMuted}`}>
          Tidak ada aset yang cocok dengan filter atau pencarian.
        </div>
      ) : (
        <div
          ref={railRef}
          onScroll={updateScrollState}
          className="scrollbar-thin -mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pb-2"
        >
          {cards.map((holding) => {
            const positive = holding.pnl >= 0;
            return (
              <article
                key={holding.id}
                className={`${cardClass} w-[264px] shrink-0 snap-start p-4 transition hover:border-neutral-300 dark:hover:border-neutral-700 lg:w-[calc((100%_-_3rem)/4)]`}
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`inline-flex min-w-0 items-center gap-1.5 rounded-full py-1 pl-2 pr-3 text-xs font-medium ${invertedChip}`}
                  >
                    <CategoryIcon category={holding.category} size={12} className="shrink-0" />
                    <span className="truncate">{holding.name}</span>
                  </span>
                  <div className="shrink-0 text-right leading-tight">
                    <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">{holding.ticker}</p>
                    <p className={`text-xs font-medium ${pnlTone(holding.pnl_pct)}`}>
                      {formatSignedPct(holding.pnl_pct)}
                    </p>
                  </div>
                </div>
                <div className="mt-5 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <p className={`text-xs ${textMuted}`}>Position Value</p>
                    <p
                      className={`mt-0.5 truncate font-semibold tracking-tight ${
                        // Billion-rupiah values ("Rp 1.234.567.890") step down to fit beside the chart.
                        formatIDR(holding.value).length > 13 ? "text-[15px]" : "text-lg"
                      }`}
                    >
                      {formatIDR(holding.value)}
                    </p>
                  </div>
                  <Sparkline data={holding.sparkline} positive={positive} width={76} height={40} />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

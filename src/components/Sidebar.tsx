"use client";

import { CalendarClock, LayoutDashboard, LogOut, Wallet, X } from "lucide-react";

import { btnIcon, CategoryIcon, invertedChip, sectionLabel, textMuted } from "@/components/ui";
import { initialsOf, type SessionUser } from "@/lib/auth";
import { formatSignedPct, formatUnitPrice, pnlTone } from "@/lib/format";
import type { CategoryFilter, HoldingWithMetricsDto } from "@/types/portfolio";

export type NavTarget = "overview" | "holdings" | "dca";

const WATCHLIST_PRIORITY = ["BTC", "ETH", "SOL"];
const WATCHLIST_SIZE = 3;

const CATEGORY_TREE: readonly { value: CategoryFilter; label: string }[] = [
  { value: "ALL", label: "All Assets" },
  { value: "CRYPTO", label: "Crypto" },
  { value: "STOCK", label: "Stocks" },
  { value: "GOLD", label: "Gold" },
];

interface WatchItem {
  ticker: string;
  name: string;
  price: number;
  change24hPct: number | null;
  pnlPct: number;
}

/** Top crypto positions (BTC/ETH/SOL first), merging duplicate lots of the same ticker. */
function buildWatchlist(holdings: readonly HoldingWithMetricsDto[]): WatchItem[] {
  const byTicker = new Map<string, WatchItem & { pnl: number; cost: number; value: number }>();
  for (const holding of holdings) {
    if (holding.category !== "CRYPTO") continue;
    const existing = byTicker.get(holding.ticker);
    if (existing) {
      existing.pnl += holding.pnl;
      existing.cost += holding.cost;
      existing.value += holding.value;
      existing.pnlPct = existing.cost > 0 ? (existing.pnl / existing.cost) * 100 : 0;
    } else {
      byTicker.set(holding.ticker, {
        ticker: holding.ticker,
        name: holding.name,
        price: holding.current_price,
        change24hPct: holding.change_24h_pct,
        pnlPct: holding.pnl_pct,
        pnl: holding.pnl,
        cost: holding.cost,
        value: holding.value,
      });
    }
  }

  const rank = (ticker: string) => {
    const index = WATCHLIST_PRIORITY.indexOf(ticker);
    return index === -1 ? WATCHLIST_PRIORITY.length : index;
  };

  return [...byTicker.values()]
    .sort((a, b) => rank(a.ticker) - rank(b.ticker) || b.value - a.value)
    .slice(0, WATCHLIST_SIZE);
}

interface SidebarProps {
  holdings: readonly HoldingWithMetricsDto[] | undefined;
  activeNav: NavTarget;
  onNavigate: (target: NavTarget) => void;
  category: CategoryFilter;
  onCategoryChange: (category: CategoryFilter) => void;
  dueCount: number;
  user: SessionUser;
  onLogout: () => void;
  /** Present in the mobile drawer only. */
  onClose?: () => void;
}

export default function Sidebar({
  holdings,
  activeNav,
  onNavigate,
  category,
  onCategoryChange,
  dueCount,
  user,
  onLogout,
  onClose,
}: SidebarProps) {
  const watchlist = holdings ? buildWatchlist(holdings) : [];
  const countFor = (filter: CategoryFilter) =>
    holdings?.filter((h) => filter === "ALL" || h.category === filter).length ?? 0;

  const navItem = (target: NavTarget, label: string, Icon: typeof Wallet, badge?: number) => {
    const active = activeNav === target;
    return (
      <button
        type="button"
        onClick={() => onNavigate(target)}
        aria-current={active ? "page" : undefined}
        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${
          active
            ? "bg-neutral-100 font-medium text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100"
            : "text-neutral-500 hover:bg-neutral-50 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800/60 dark:hover:text-neutral-100"
        }`}
      >
        <Icon size={16} aria-hidden />
        <span className="flex-1 text-left">{label}</span>
        {badge !== undefined && badge > 0 && (
          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${invertedChip}`}>
            {badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="flex h-full flex-col gap-7 overflow-y-auto border-r border-neutral-200/80 bg-white px-4 py-5 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className={`grid size-9 place-items-center rounded-full text-xs font-bold tracking-wider ${invertedChip}`}>
            WR
          </span>
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-[0.2em] text-neutral-900 dark:text-neutral-100">WHITEROCK</p>
            <p className={`text-[11px] ${textMuted}`}>Institutional Terminal</p>
          </div>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Tutup menu" className={btnIcon}>
            <X size={16} aria-hidden />
          </button>
        )}
      </div>

      <section aria-labelledby="watchlist-heading" className="space-y-2.5">
        <h2 id="watchlist-heading" className={`${sectionLabel} px-1`}>
          Live Watchlist
        </h2>
        {holdings === undefined &&
          Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-[84px] animate-pulse rounded-xl bg-neutral-100 dark:bg-neutral-800" />
          ))}
        {holdings !== undefined && watchlist.length === 0 && (
          <p className={`rounded-xl border border-dashed border-neutral-200 px-3 py-3 text-xs dark:border-neutral-700 ${textMuted}`}>
            Tambahkan aset kripto untuk melihat harga live.
          </p>
        )}
        {watchlist.map((item) => (
          <div
            key={item.ticker}
            className="rounded-xl border border-neutral-200/80 bg-neutral-50 px-3 py-2.5 dark:border-neutral-800 dark:bg-neutral-950"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white ring-1 ring-neutral-200 dark:bg-neutral-900 dark:ring-neutral-700">
                  <CategoryIcon category="CRYPTO" size={12} />
                </span>
                <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">{item.ticker}</span>
                <span className={`truncate text-[11px] ${textMuted}`}>{item.name}</span>
              </div>
              {item.change24hPct !== null && (
                <span
                  className={`text-[11px] font-medium ${pnlTone(item.change24hPct)}`}
                  title="Perubahan harga 24 jam"
                >
                  {formatSignedPct(item.change24hPct)}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {formatUnitPrice(item.price)}
            </p>
            <div className="mt-0.5 flex items-center justify-between text-[11px]">
              <span className="text-neutral-400 dark:text-neutral-500">Unrealized P&amp;L</span>
              <span className={`font-medium ${pnlTone(item.pnlPct)}`}>{formatSignedPct(item.pnlPct)}</span>
            </div>
          </div>
        ))}
      </section>

      <nav aria-labelledby="menu-heading" className="space-y-1">
        <h2 id="menu-heading" className={`${sectionLabel} mb-2 px-1`}>
          Main Menu
        </h2>
        {navItem("overview", "Overview", LayoutDashboard)}
        {navItem("holdings", "Holdings", Wallet)}
        <ul className="my-1 ml-5 space-y-0.5 border-l border-neutral-200 pl-3 dark:border-neutral-800">
          {CATEGORY_TREE.map((node) => {
            const active = category === node.value;
            return (
              <li key={node.value}>
                <button
                  type="button"
                  onClick={() => onCategoryChange(node.value)}
                  aria-pressed={active}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] transition ${
                    active
                      ? "font-medium text-neutral-900 dark:text-neutral-100"
                      : "text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                  }`}
                >
                  <span>{node.label}</span>
                  <span className="text-[11px] text-neutral-400 dark:text-neutral-500">{countFor(node.value)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {navItem("dca", "DCA Schedule", CalendarClock, dueCount)}
      </nav>

      <div className="mt-auto space-y-3">
        <div className="flex items-center gap-3 rounded-xl border border-neutral-200/80 bg-neutral-50 p-2.5 dark:border-neutral-800 dark:bg-neutral-950">
          <span
            aria-hidden
            className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${invertedChip}`}
          >
            {initialsOf(user.name)}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">{user.name}</p>
            <p className={`truncate text-[11px] ${textMuted}`}>{user.email}</p>
          </div>
          <button type="button" onClick={onLogout} aria-label="Logout" title="Logout" className={btnIcon}>
            <LogOut size={15} aria-hidden />
          </button>
        </div>
        <p className="px-1 text-[11px] leading-relaxed text-neutral-400 dark:text-neutral-500">
          Harga kripto: CoinGecko (IDR). Saham &amp; emas memakai harga manual.
        </p>
      </div>
    </div>
  );
}

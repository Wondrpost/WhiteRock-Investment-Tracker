"use client";

import { CalendarPlus, Menu, Plus, Search } from "lucide-react";

import ThemeToggle from "@/components/ThemeToggle";
import { btnIcon, btnPrimary, btnSecondary } from "@/components/ui";
import { formatSyncTime } from "@/lib/format";

interface TopBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  /** null while the first load is in flight. */
  stale: boolean | null;
  pricesUpdatedAt: number | null;
  onOpenMenu: () => void;
  onAddDca: () => void;
  onAddAsset: () => void;
}

const badgeBase =
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wider";

function SyncBadge({ stale, pricesUpdatedAt }: { stale: boolean | null; pricesUpdatedAt: number | null }) {
  if (stale === null) {
    return (
      <span className={`${badgeBase} border-neutral-200 bg-white text-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-500`}>
        <span className="size-1.5 rounded-full bg-neutral-300 dark:bg-neutral-600" />
        SYNC
      </span>
    );
  }
  const title = `Sinkron harga terakhir: ${formatSyncTime(pricesUpdatedAt)}`;
  if (stale) {
    return (
      <span
        title={title}
        className={`${badgeBase} border-dashed border-neutral-300 bg-neutral-100 text-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400`}
      >
        <span className="size-1.5 rounded-full bg-neutral-400 dark:bg-neutral-500" />
        STALE
      </span>
    );
  }
  return (
    <span
      title={title}
      className={`${badgeBase} border-neutral-200 bg-white text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100`}
    >
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-neutral-900 opacity-40 dark:bg-neutral-100" />
        <span className="relative inline-flex size-1.5 rounded-full bg-neutral-900 dark:bg-neutral-100" />
      </span>
      LIVE
    </span>
  );
}

export default function TopBar({
  search,
  onSearchChange,
  stale,
  pricesUpdatedAt,
  onOpenMenu,
  onAddDca,
  onAddAsset,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-neutral-200/80 bg-neutral-50/85 backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-950/85">
      <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <button type="button" onClick={onOpenMenu} aria-label="Buka menu" className={`${btnIcon} lg:hidden`}>
          <Menu size={18} aria-hidden />
        </button>

        <label className="relative min-w-0 flex-1 sm:max-w-md">
          <span className="sr-only">Cari aset</span>
          <Search
            size={16}
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-neutral-500"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search ticker or asset name..."
            className="w-full rounded-xl border border-neutral-200/80 bg-white py-2 pl-9 pr-3 text-sm text-neutral-900 placeholder:text-neutral-400 transition focus:border-neutral-400 focus:outline-none focus:ring-4 focus:ring-neutral-900/5 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-600 dark:focus:border-neutral-600 dark:focus:ring-white/5"
          />
        </label>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <span className="hidden sm:inline-flex">
            <SyncBadge stale={stale} pricesUpdatedAt={pricesUpdatedAt} />
          </span>
          <ThemeToggle className="size-9" />
          <button type="button" onClick={onAddDca} className={btnSecondary} aria-label="Tambah jadwal DCA">
            <CalendarPlus size={16} aria-hidden className="sm:hidden" />
            <span className="hidden sm:inline">+ Jadwal DCA</span>
          </button>
          <button type="button" onClick={onAddAsset} className={btnPrimary} aria-label="Tambah aset">
            <Plus size={16} aria-hidden className="sm:hidden" />
            <span className="hidden sm:inline">+ Add Asset</span>
          </button>
        </div>
      </div>
    </header>
  );
}

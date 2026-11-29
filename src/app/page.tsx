"use client";

import { CircleAlert, Inbox, Plus, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import useSWR from "swr";

import AllocationDonut from "@/components/AllocationDonut";
import AssetHighlightCards from "@/components/AssetHighlightCards";
import AuthScreen from "@/components/AuthScreen";
import DashboardSkeleton from "@/components/DashboardSkeleton";
import DcaBanner from "@/components/DcaBanner";
import DcaModal from "@/components/DcaModal";
import HoldingModal, { type HoldingModalMode } from "@/components/HoldingModal";
import HoldingsTable from "@/components/HoldingsTable";
import Sidebar, { type NavTarget } from "@/components/Sidebar";
import SummaryCards from "@/components/SummaryCards";
import { ToastViewport, useToasts } from "@/components/Toast";
import TopBar from "@/components/TopBar";
import { btnPrimary, btnSecondary, cardClass, invertedChip, textMuted } from "@/components/ui";
import {
  getServerSessionSnapshot,
  getSessionSnapshot,
  logout,
  parseSession,
  subscribeSession,
  type SessionUser,
} from "@/lib/auth";
import { errorMessage, fetcher } from "@/lib/fetcher";
import type { CategoryFilter, PortfolioResponse } from "@/types/portfolio";

const REFRESH_INTERVAL_MS = 12_000;

/**
 * Auth gate on whiterock_current_user. localStorage is read only on the client after hydration:
 * the server snapshot is `undefined`, so the server HTML and the first client render are the
 * same splash (no hydration mismatch). useSyncExternalStore is used instead of
 * useEffect + setState because the project's react-hooks lint rejects set-state-in-effect, and it
 * also re-renders on login/logout in this tab and on storage events from other tabs.
 */
export default function HomePage() {
  const rawSession = useSyncExternalStore<string | null | undefined>(
    subscribeSession,
    getSessionSnapshot,
    getServerSessionSnapshot,
  );
  // undefined = still hydrating, null = logged out, object = logged in.
  const user = useMemo(() => (rawSession === undefined ? undefined : parseSession(rawSession)), [rawSession]);

  if (user === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center" aria-busy="true" aria-label="Memuat">
        <span className={`grid size-10 animate-pulse place-items-center rounded-full text-xs font-bold ${invertedChip}`}>
          WR
        </span>
      </div>
    );
  }

  if (user === null) return <AuthScreen />;

  // Keyed by email so switching accounts starts with fresh dashboard state.
  return <Dashboard key={user.email} user={user} onLogout={logout} />;
}

function Dashboard({ user, onLogout }: { user: SessionUser; onLogout: () => void }) {
  const { data, error, isLoading, mutate } = useSWR<PortfolioResponse, Error>(
    "/api/portfolio",
    fetcher<PortfolioResponse>,
    { refreshInterval: REFRESH_INTERVAL_MS },
  );

  const { toasts, notify, dismiss } = useToasts();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [activeNav, setActiveNav] = useState<NavTarget>("overview");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [holdingModal, setHoldingModal] = useState<HoldingModalMode | null>(null);
  const [dcaModalOpen, setDcaModalOpen] = useState(false);

  const refresh = useCallback(async () => {
    try {
      await mutate();
    } catch {
      // SWR keeps the last good data and exposes the failure through `error`.
    }
  }, [mutate]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const holdings = useMemo(() => data?.holdings ?? [], [data]);

  // Search narrows by ticker/name; category narrows by asset class. Both feed cards + table.
  const visibleHoldings = useMemo(() => {
    const query = search.trim().toLowerCase();
    return holdings.filter(
      (holding) =>
        (category === "ALL" || holding.category === category) &&
        (query === "" ||
          holding.ticker.toLowerCase().includes(query) ||
          holding.name.toLowerCase().includes(query)),
    );
  }, [holdings, search, category]);

  const counts = useMemo<Record<CategoryFilter, number>>(
    () => ({
      ALL: holdings.length,
      CRYPTO: holdings.filter((h) => h.category === "CRYPTO").length,
      STOCK: holdings.filter((h) => h.category === "STOCK").length,
      GOLD: holdings.filter((h) => h.category === "GOLD").length,
    }),
    [holdings],
  );

  const dueDca = data?.due_dca ?? [];
  // A failed refresh means everything on screen is from the last successful sync.
  const stale = data ? data.prices_stale || error !== undefined : null;

  const navigate = (target: NavTarget) => {
    setActiveNav(target);
    setDrawerOpen(false);
    if (target === "dca" && dueDca.length === 0) {
      // No due plans to show, so the schedule entry point is creating one.
      setDcaModalOpen(true);
      return;
    }
    // Section ids match the nav targets: #overview, #holdings, #dca.
    document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const selectCategory = (next: CategoryFilter) => {
    setCategory(next);
    setDrawerOpen(false);
  };

  const sidebarProps = {
    holdings: data?.holdings,
    activeNav,
    onNavigate: navigate,
    category,
    onCategoryChange: selectCategory,
    dueCount: dueDca.length,
    user,
    onLogout,
  };

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">
        <Sidebar {...sidebarProps} />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu navigasi">
          <div
            className="absolute inset-0 bg-neutral-900/30 backdrop-blur-[2px] dark:bg-black/60"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-64 shadow-2xl">
            <Sidebar {...sidebarProps} onClose={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <TopBar
          search={search}
          onSearchChange={setSearch}
          stale={stale}
          pricesUpdatedAt={data?.prices_updated_at ?? null}
          onOpenMenu={() => setDrawerOpen(true)}
          onAddDca={() => setDcaModalOpen(true)}
          onAddAsset={() => setHoldingModal({ kind: "create" })}
        />

        <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          {!data && isLoading && <DashboardSkeleton />}

          {!data && error && (
            <div className={`${cardClass} flex flex-col items-center gap-3 px-6 py-16 text-center`}>
              <CircleAlert size={28} aria-hidden className="text-neutral-400 dark:text-neutral-500" />
              <div>
                <p className="font-semibold">Gagal memuat portofolio</p>
                <p className={`mt-1 text-sm ${textMuted}`}>{errorMessage(error)}</p>
              </div>
              <button type="button" onClick={() => void refresh()} className={btnSecondary}>
                <RefreshCw size={14} aria-hidden />
                Coba lagi
              </button>
            </div>
          )}

          {data && error && (
            <p className="flex items-center gap-2 rounded-xl border border-dashed border-neutral-300 bg-white px-4 py-2.5 text-xs text-neutral-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
              <CircleAlert size={14} aria-hidden className="shrink-0" />
              Gagal memperbarui data ({errorMessage(error)}). Menampilkan data terakhir yang berhasil dimuat.
            </p>
          )}

          {data && holdings.length === 0 && (
            <div className={`${cardClass} flex flex-col items-center gap-4 px-6 py-20 text-center`}>
              <span className="grid size-14 place-items-center rounded-full bg-neutral-100 dark:bg-neutral-800">
                <Inbox size={24} aria-hidden className={textMuted} />
              </span>
              <div>
                <p className="text-lg font-semibold tracking-tight">Portofolio masih kosong</p>
                <p className={`mt-1 max-w-sm text-sm ${textMuted}`}>
                  Tambahkan aset kripto, saham, atau emas pertama Anda untuk mulai memantau nilai, P&amp;L, dan alokasi
                  secara real-time.
                </p>
              </div>
              <button type="button" onClick={() => setHoldingModal({ kind: "create" })} className={btnPrimary}>
                <Plus size={16} aria-hidden />
                Add Asset
              </button>
            </div>
          )}

          {data && holdings.length > 0 && (
            <>
              <DcaBanner items={dueDca} refresh={refresh} notify={notify} />

              <AssetHighlightCards holdings={visibleHoldings} />

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-8">
                  <HoldingsTable
                    holdings={visibleHoldings}
                    category={category}
                    onCategoryChange={setCategory}
                    counts={counts}
                    pricesStale={stale ?? false}
                    onEdit={(holding) => setHoldingModal({ kind: "edit", holding })}
                    refresh={refresh}
                    notify={notify}
                  />
                </div>
                <div className="space-y-6 lg:col-span-4">
                  <AllocationDonut data={data} />
                  <SummaryCards summary={data.summary} />
                </div>
              </div>
            </>
          )}
        </main>
      </div>

      {holdingModal && (
        <HoldingModal
          mode={holdingModal}
          onClose={() => setHoldingModal(null)}
          refresh={refresh}
          notify={notify}
        />
      )}
      {dcaModalOpen && (
        <DcaModal holdings={holdings} onClose={() => setDcaModalOpen(false)} refresh={refresh} notify={notify} />
      )}

      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}

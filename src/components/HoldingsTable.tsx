"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";

import Modal from "@/components/Modal";
import type { Notify } from "@/components/Toast";
import {
  btnIcon,
  btnPrimary,
  btnSecondary,
  cardClass,
  CategoryIcon,
  invertedChip,
  SegmentedControl,
  Spinner,
  textMuted,
} from "@/components/ui";
import { apiRequest, errorMessage } from "@/lib/fetcher";
import {
  formatIDR,
  formatQuantity,
  formatSignedIDR,
  formatSignedPct,
  formatUnitPrice,
  pnlTone,
} from "@/lib/format";
import type {
  CategoryFilter,
  DeleteHoldingResponse,
  HoldingWithMetricsDto,
} from "@/types/portfolio";

type RowStatus = "LIVE" | "STALE" | "MANUAL";

function rowStatus(holding: HoldingWithMetricsDto, pricesStale: boolean): RowStatus {
  if (holding.price_source === "MANUAL") return "MANUAL";
  // COST = crypto without any live quote (CoinGecko down / unknown id): treat as stale.
  if (holding.price_source === "COST" || pricesStale) return "STALE";
  return "LIVE";
}

const pillBase = "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wider";

function StatusPill({ status }: { status: RowStatus }) {
  switch (status) {
    case "LIVE":
      return (
        <span className={`${pillBase} bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100`}>
          <span className="size-1.5 rounded-full bg-neutral-900 dark:bg-neutral-100" />
          LIVE
        </span>
      );
    case "STALE":
      return (
        <span
          className={`${pillBase} border border-dashed border-neutral-300 text-neutral-500 dark:border-neutral-700 dark:text-neutral-400`}
        >
          <span className="size-1.5 rounded-full bg-neutral-400 dark:bg-neutral-500" />
          STALE
        </span>
      );
    case "MANUAL":
      return (
        <span className={`${pillBase} border border-neutral-200 text-neutral-500 dark:border-neutral-700 dark:text-neutral-400`}>
          MANUAL
        </span>
      );
  }
}

interface HoldingsTableProps {
  holdings: HoldingWithMetricsDto[];
  category: CategoryFilter;
  onCategoryChange: (category: CategoryFilter) => void;
  counts: Record<CategoryFilter, number>;
  pricesStale: boolean;
  onEdit: (holding: HoldingWithMetricsDto) => void;
  refresh: () => Promise<void>;
  notify: Notify;
}

export default function HoldingsTable({
  holdings,
  category,
  onCategoryChange,
  counts,
  pricesStale,
  onEdit,
  refresh,
  notify,
}: HoldingsTableProps) {
  const [pendingDelete, setPendingDelete] = useState<HoldingWithMetricsDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    try {
      await apiRequest<DeleteHoldingResponse>(`/api/holdings/${pendingDelete.id}`, "DELETE");
      await refresh();
      notify({
        tone: "success",
        title: `${pendingDelete.ticker} dihapus`,
        description: "Holding dan jadwal DCA terkait telah dihapus.",
      });
      setPendingDelete(null);
    } catch (error) {
      notify({ tone: "error", title: `Gagal menghapus ${pendingDelete.ticker}`, description: errorMessage(error) });
    } finally {
      setDeleting(false);
    }
  };

  const tabs = [
    { value: "ALL", label: "All", count: counts.ALL },
    { value: "CRYPTO", label: "CRYPTO", count: counts.CRYPTO },
    { value: "STOCK", label: "STOCK", count: counts.STOCK },
    { value: "GOLD", label: "GOLD", count: counts.GOLD },
  ] as const;

  const th = "px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-neutral-400 dark:text-neutral-500";
  // Edit/Delete stay visible while the wide table scrolls horizontally inside the 8-col layout.
  const stickyActions = "sticky right-0 shadow-[-12px_0_12px_-12px_rgba(23,23,23,0.18)] dark:shadow-[-12px_0_12px_-12px_rgba(0,0,0,0.7)]";
  const cellStrong = "text-neutral-900 dark:text-neutral-100";
  const cellSoft = "text-neutral-700 dark:text-neutral-300";

  return (
    <section id="holdings" aria-labelledby="holdings-heading" className={`${cardClass} scroll-mt-24`}>
      <div className="flex flex-col gap-3 border-b border-neutral-200/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-800">
        <div>
          <h2 id="holdings-heading" className="text-base font-semibold tracking-tight">
            Portfolio Holdings
          </h2>
          <p className={`text-xs ${textMuted}`}>{holdings.length} aset ditampilkan</p>
        </div>
        <div className="overflow-x-auto">
          <SegmentedControl
            ariaLabel="Filter kategori"
            options={tabs}
            value={category}
            onChange={onCategoryChange}
          />
        </div>
      </div>

      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[1040px] text-sm">
          <thead className="border-b border-neutral-200/80 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-950">
            <tr>
              <th scope="col" className={`${th} text-left`}>Asset</th>
              <th scope="col" className={`${th} text-left`}>Kategori</th>
              <th scope="col" className={`${th} text-left`}>Status</th>
              <th scope="col" className={`${th} text-right`}>Quantity</th>
              <th scope="col" className={`${th} text-right`}>Avg Buy</th>
              <th scope="col" className={`${th} text-right`}>Current</th>
              <th scope="col" className={`${th} text-right`}>Total Value</th>
              <th scope="col" className={`${th} text-right`}>Unrealized P&amp;L</th>
              <th scope="col" className={`${th} ${stickyActions} bg-neutral-50 text-right dark:bg-neutral-950`}>
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {holdings.length === 0 && (
              <tr>
                <td colSpan={9} className={`px-4 py-10 text-center text-sm ${textMuted}`}>
                  Tidak ada aset yang cocok dengan filter atau pencarian.
                </td>
              </tr>
            )}
            {holdings.map((holding) => (
              <tr key={holding.id} className="group transition hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className={`grid size-8 shrink-0 place-items-center rounded-full ${invertedChip}`}>
                      <CategoryIcon category={holding.category} size={14} />
                    </span>
                    <div className="min-w-0">
                      <p className={`font-semibold ${cellStrong}`}>{holding.ticker}</p>
                      <p className={`max-w-[180px] truncate text-xs ${textMuted}`}>{holding.name}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                    {holding.category}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={rowStatus(holding, pricesStale)} />
                </td>
                <td className={`whitespace-nowrap px-4 py-3 text-right ${cellSoft}`}>
                  {formatQuantity(holding.quantity, holding.category)}
                </td>
                <td className={`whitespace-nowrap px-4 py-3 text-right ${cellSoft}`}>
                  {formatUnitPrice(holding.avg_buy_price)}
                </td>
                <td className={`whitespace-nowrap px-4 py-3 text-right font-medium ${cellStrong}`}>
                  {formatUnitPrice(holding.current_price)}
                </td>
                <td className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${cellStrong}`}>
                  {formatIDR(holding.value)}
                </td>
                <td className={`whitespace-nowrap px-4 py-3 text-right ${pnlTone(holding.pnl)}`}>
                  <p className="font-medium">{formatSignedIDR(holding.pnl)}</p>
                  <p className="text-xs">{formatSignedPct(holding.pnl_pct)}</p>
                </td>
                <td
                  className={`whitespace-nowrap px-3 py-3 text-right ${stickyActions} bg-white transition group-hover:bg-neutral-50 dark:bg-neutral-900 dark:group-hover:bg-neutral-800`}
                >
                  <div className="inline-flex gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(holding)}
                      aria-label={`Edit ${holding.ticker}`}
                      title="Edit"
                      className={btnIcon}
                    >
                      <Pencil size={15} aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(holding)}
                      aria-label={`Hapus ${holding.ticker}`}
                      title="Hapus"
                      className={btnIcon}
                    >
                      <Trash2 size={15} aria-hidden />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pendingDelete && (
        <Modal
          title={`Hapus ${pendingDelete.ticker}?`}
          description={`${pendingDelete.name} beserta seluruh jadwal DCA terkait akan dihapus permanen.`}
          onClose={() => setPendingDelete(null)}
          dismissible={!deleting}
        >
          <div className="rounded-xl bg-neutral-50 px-4 py-3 text-sm dark:bg-neutral-950">
            <div className="flex justify-between">
              <span className={textMuted}>Quantity</span>
              <span className="font-medium">{formatQuantity(pendingDelete.quantity, pendingDelete.category)}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className={textMuted}>Nilai posisi</span>
              <span className="font-medium">{formatIDR(pendingDelete.value)}</span>
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              disabled={deleting}
              className={btnSecondary}
            >
              Batal
            </button>
            <button type="button" onClick={() => void confirmDelete()} disabled={deleting} className={btnPrimary}>
              {deleting ? <Spinner /> : <Trash2 size={14} aria-hidden />}
              {deleting ? "Menghapus..." : "Hapus holding"}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}

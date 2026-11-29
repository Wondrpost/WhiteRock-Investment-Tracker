"use client";

import { CalendarClock, Zap } from "lucide-react";
import { useRef, useState } from "react";

import { Spinner } from "@/components/ui";
import type { Notify } from "@/components/Toast";
import { apiRequest, errorMessage } from "@/lib/fetcher";
import {
  formatFrequency,
  formatIDR,
  formatIsoDate,
  formatQuantity,
  formatUnitPrice,
} from "@/lib/format";
import type { DueDcaDto, ExecuteDcaResponse } from "@/types/portfolio";

interface DcaBannerProps {
  items: DueDcaDto[];
  refresh: () => Promise<void>;
  notify: Notify;
}

export default function DcaBanner({ items, refresh, notify }: DcaBannerProps) {
  const [pending, setPending] = useState<ReadonlySet<number>>(new Set());
  // Synchronous guard: state updates land after the event, a ref blocks a same-tick double click.
  const inFlight = useRef(new Set<number>());

  if (items.length === 0) return null;

  const setPendingFor = (id: number, isPending: boolean) => {
    setPending((current) => {
      const next = new Set(current);
      if (isPending) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const execute = async (item: DueDcaDto) => {
    if (inFlight.current.has(item.id)) return;
    inFlight.current.add(item.id);
    setPendingFor(item.id, true);
    try {
      const result = await apiRequest<ExecuteDcaResponse>(`/api/dca/${item.id}/execute`, "POST");
      const { execution, holding } = result;
      const quantity = formatQuantity(execution.quantity_bought, holding.category);
      const quantityLabel = holding.category === "CRYPTO" ? `${quantity} ${item.ticker}` : quantity;
      notify({
        tone: "success",
        title: `DCA ${item.ticker} berhasil dieksekusi`,
        description: `+${quantityLabel} @ ${formatUnitPrice(execution.price)} · berikutnya ${formatIsoDate(
          result.next_run_date,
        )}`,
      });
    } catch (error) {
      notify({ tone: "error", title: `Gagal eksekusi DCA ${item.ticker}`, description: errorMessage(error) });
    } finally {
      // Refresh in both cases: success removes the item; a 400 means another tab already ran it.
      await refresh();
      inFlight.current.delete(item.id);
      setPendingFor(item.id, false);
    }
  };

  return (
    <section
      id="dca"
      aria-labelledby="dca-banner-heading"
      // Inverted surface in both themes (dark on light, light on dark) so the alert stands out.
      className="scroll-mt-24 overflow-hidden rounded-2xl border border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900"
    >
      <div className="flex flex-col gap-1 px-5 pb-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-full bg-white/10 dark:bg-neutral-900/10">
            <CalendarClock size={16} aria-hidden />
          </span>
          <div>
            <h2 id="dca-banner-heading" className="text-sm font-semibold">
              Smart DCA · {items.length} jadwal jatuh tempo
            </h2>
            <p className="text-xs text-neutral-400 dark:text-neutral-500">
              Eksekusi membeli aset senilai nominal DCA pada harga terkini (kripto: live CoinGecko, saham/emas:
              harga manual).
            </p>
          </div>
        </div>
      </div>

      <ul className="divide-y divide-white/10 border-t border-white/10 dark:divide-neutral-900/10 dark:border-neutral-900/10">
        {items.map((item) => {
          const isPending = pending.has(item.id);
          return (
            <li
              key={item.id}
              className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-neutral-900 dark:bg-neutral-900 dark:text-white">
                  {item.ticker}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.name}</p>
                  <p className="text-xs text-neutral-400 dark:text-neutral-500">
                    {formatFrequency(item.frequency)} · jatuh tempo {formatIsoDate(item.next_run_date)}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <div className="text-left sm:text-right">
                  <p className="text-[11px] uppercase tracking-wider text-neutral-400 dark:text-neutral-500">Nominal</p>
                  <p className="text-sm font-semibold">{formatIDR(item.amount_idr)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void execute(item)}
                  disabled={isPending}
                  aria-busy={isPending}
                  className="inline-flex min-w-[136px] items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-sm font-medium text-neutral-900 transition hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-60 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800 dark:focus-visible:outline-neutral-900"
                >
                  {isPending ? <Spinner /> : <Zap size={14} aria-hidden />}
                  {isPending ? "Memproses..." : "Eksekusi DCA"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

"use client";

import { CircleAlert } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import Modal from "@/components/Modal";
import type { Notify } from "@/components/Toast";
import {
  alertClass,
  btnPrimary,
  btnSecondary,
  Field,
  inputClass,
  invertedChip,
  SegmentedControl,
  Spinner,
} from "@/components/ui";
import { isValidIsoDate, todayWIB } from "@/lib/dca";
import { apiRequest, errorMessage } from "@/lib/fetcher";
import { formatFrequency, formatIDR, formatIsoDate, formatQuantity } from "@/lib/format";
import type {
  CreateDcaRequest,
  DcaFrequency,
  DcaPlanDto,
  HoldingWithMetricsDto,
} from "@/types/portfolio";

const AMOUNT_PRESETS = [100_000, 500_000, 1_000_000];

interface DcaModalProps {
  holdings: HoldingWithMetricsDto[];
  onClose: () => void;
  refresh: () => Promise<void>;
  notify: Notify;
}

export default function DcaModal({ holdings, onClose, refresh, notify }: DcaModalProps) {
  const formId = useId();
  const today = todayWIB();

  const [holdingId, setHoldingId] = useState(holdings[0] ? String(holdings[0].id) : "");
  const [amount, setAmount] = useState("500000");
  const [frequency, setFrequency] = useState<DcaFrequency>("WEEKLY");
  const [nextRunDate, setNextRunDate] = useState(today);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const holding = holdings.find((item) => String(item.id) === holdingId);
  const amountValue = Number(amount);
  const amountValid = amount.trim() !== "" && Number.isFinite(amountValue) && amountValue > 0;
  const estimate =
    holding && amountValid && holding.current_price > 0 ? amountValue / holding.current_price : null;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    if (!holding) return setError("Pilih aset untuk jadwal DCA.");
    if (!amountValid) return setError("Nominal DCA harus berupa angka > 0.");
    if (nextRunDate !== "" && !isValidIsoDate(nextRunDate)) {
      return setError("Tanggal eksekusi tidak valid.");
    }

    setSubmitting(true);
    setError(null);
    try {
      const body: CreateDcaRequest = {
        holding_id: holding.id,
        amount_idr: amountValue,
        frequency,
        ...(nextRunDate !== "" && { next_run_date: nextRunDate }),
      };
      const plan = await apiRequest<DcaPlanDto>("/api/dca", "POST", body);
      await refresh();
      notify({
        tone: "success",
        title: `Jadwal DCA ${holding.ticker} dibuat`,
        description: `${formatFrequency(plan.frequency)} ${formatIDR(plan.amount_idr)} · mulai ${formatIsoDate(
          plan.next_run_date,
        )}${plan.next_run_date <= today ? " (jatuh tempo sekarang)" : ""}`,
      });
      onClose();
    } catch (requestError) {
      setError(errorMessage(requestError));
      setSubmitting(false);
    }
  };

  const ids = {
    holding: `${formId}-holding`,
    amount: `${formId}-amount`,
    date: `${formId}-date`,
  };

  return (
    <Modal
      title="Jadwal DCA Baru"
      description="Beli aset secara rutin dengan nominal tetap (Dollar-Cost Averaging)."
      onClose={onClose}
      dismissible={!submitting}
    >
      {holdings.length === 0 ? (
        <div className="space-y-4">
          <p className="rounded-xl bg-neutral-50 px-4 py-3 text-sm text-neutral-600 dark:bg-neutral-950 dark:text-neutral-300">
            Belum ada aset. Tambahkan aset terlebih dahulu sebelum membuat jadwal DCA.
          </p>
          <div className="flex justify-end">
            <button type="button" onClick={onClose} className={btnSecondary}>
              Tutup
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
          <Field label="Aset" htmlFor={ids.holding}>
            <select
              id={ids.holding}
              value={holdingId}
              onChange={(event) => setHoldingId(event.target.value)}
              className={inputClass}
            >
              {holdings.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.ticker} — {item.name} ({item.category})
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="Nominal per eksekusi (IDR)"
            htmlFor={ids.amount}
            hint={
              estimate !== null && holding
                ? `≈ ${formatQuantity(estimate, holding.category)}${
                    holding.category === "CRYPTO" ? ` ${holding.ticker}` : ""
                  } pada harga saat ini`
                : undefined
            }
          >
            <input
              id={ids.amount}
              type="number"
              inputMode="numeric"
              min="0"
              step="any"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              onWheel={(event) => event.currentTarget.blur()}
              className={inputClass}
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {AMOUNT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                    amountValue === preset
                      ? `border-neutral-900 dark:border-neutral-100 ${invertedChip}`
                      : "border-neutral-200 text-neutral-600 hover:border-neutral-300 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-700"
                  }`}
                >
                  {formatIDR(preset)}
                </button>
              ))}
            </div>
          </Field>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">Frekuensi</span>
            <SegmentedControl
              ariaLabel="Frekuensi DCA"
              value={frequency}
              onChange={setFrequency}
              options={[
                { value: "WEEKLY", label: "Mingguan" },
                { value: "MONTHLY", label: "Bulanan" },
              ]}
              stretch
            />
          </div>

          <Field
            label="Eksekusi pertama"
            htmlFor={ids.date}
            hint="Tanggal hari ini (WIB) membuat jadwal langsung jatuh tempo dan muncul di banner DCA."
          >
            <input
              id={ids.date}
              type="date"
              value={nextRunDate}
              onChange={(event) => setNextRunDate(event.target.value)}
              className={inputClass}
            />
          </Field>

          {error && (
            <p role="alert" className={alertClass}>
              <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} disabled={submitting} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Spinner />}
              {submitting ? "Menyimpan..." : "Buat jadwal"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

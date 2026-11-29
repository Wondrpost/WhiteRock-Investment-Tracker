"use client";

import { Calculator, CircleAlert } from "lucide-react";
import { useId, useState, type FormEvent, type WheelEvent } from "react";

import Modal from "@/components/Modal";
import type { Notify } from "@/components/Toast";
import {
  alertClass,
  btnPrimary,
  btnSecondary,
  CategoryIcon,
  Field,
  inputClass,
  invertedChip,
  SegmentedControl,
  Spinner,
  textMuted,
} from "@/components/ui";
import { apiRequest, errorMessage } from "@/lib/fetcher";
import { formatIDR, formatQuantity, formatUnitPrice } from "@/lib/format";
import { CRYPTO_PRESETS } from "@/lib/presets";
import type {
  AssetCategory,
  CreateHoldingRequest,
  HoldingDto,
  HoldingWithMetricsDto,
  UpdateHoldingRequest,
} from "@/types/portfolio";

export type HoldingModalMode = { kind: "create" } | { kind: "edit"; holding: HoldingWithMetricsDto };

interface HoldingModalProps {
  mode: HoldingModalMode;
  onClose: () => void;
  refresh: () => Promise<void>;
  notify: Notify;
}

const CATEGORY_OPTIONS = [
  { value: "CRYPTO", label: "Crypto" },
  { value: "STOCK", label: "Stock" },
  { value: "GOLD", label: "Gold" },
] as const;

const QUANTITY_UNIT: Record<AssetCategory, string> = { CRYPTO: "unit", STOCK: "lembar", GOLD: "gram" };
const SHARES_PER_LOT = 100;

/** Parses a positive number from a text input; null when empty or invalid. */
function parsePositive(raw: string): number | null {
  if (raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** avg = total / quantity, or null when either input is missing or the result isn't a usable price. */
function deriveAvgPrice(totalInvested: number | null, quantity: number | null): number | null {
  if (totalInvested === null || quantity === null) return null;
  const avg = totalInvested / quantity;
  return Number.isFinite(avg) && avg > 0 ? avg : null;
}

const numberInputProps = {
  type: "number",
  inputMode: "decimal",
  step: "any",
  min: "0",
  // Prevent accidental value changes when scrolling the page over a focused input.
  onWheel: (event: WheelEvent<HTMLInputElement>) => event.currentTarget.blur(),
} as const;

export default function HoldingModal({ mode, onClose, refresh, notify }: HoldingModalProps) {
  const editing = mode.kind === "edit" ? mode.holding : null;
  const formId = useId();

  const [category, setCategory] = useState<AssetCategory>(editing?.category ?? "CRYPTO");
  const [presetId, setPresetId] = useState("");
  const [ticker, setTicker] = useState("");
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState(editing ? String(editing.quantity) : "");
  // Create mode asks for total money invested; edit mode keeps editing avg_buy_price directly.
  const [totalInvested, setTotalInvested] = useState("");
  const [avgBuyPrice, setAvgBuyPrice] = useState(editing ? String(editing.avg_buy_price) : "");
  const [manualPrice, setManualPrice] = useState(
    editing?.manual_price != null ? String(editing.manual_price) : "",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCrypto = category === "CRYPTO";
  const unit = QUANTITY_UNIT[category];
  const preset = CRYPTO_PRESETS.find((item) => item.coingeckoId === presetId);
  const quantityValue = parsePositive(quantity);
  const totalValue = parsePositive(totalInvested);
  const derivedAvg = deriveAvgPrice(totalValue, quantityValue);
  const avgValue = editing ? parsePositive(avgBuyPrice) : derivedAvg;

  const validate = (): string | null => {
    if (!editing) {
      if (isCrypto && !preset) return "Pilih aset kripto dari daftar preset.";
      if (!isCrypto && ticker.trim() === "") return "Ticker wajib diisi.";
      if (!isCrypto && name.trim() === "") return "Nama aset wajib diisi.";
      if (totalValue === null) return "Total uang diinvestasikan harus berupa angka > 0.";
      if (quantityValue === null) return "Jumlah unit harus berupa angka > 0.";
      if (derivedAvg === null) return "Harga beli rata-rata tidak dapat dihitung dari input ini.";
    } else {
      if (quantityValue === null) return "Quantity harus berupa angka > 0.";
      if (avgValue === null) return "Avg buy price harus berupa angka > 0.";
    }
    if (!isCrypto && parsePositive(manualPrice) === null) return "Harga manual wajib diisi (> 0).";
    return null;
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const problem = validate();
    // The null checks are already covered by validate(); repeated here for type narrowing.
    if (problem || quantityValue === null || avgValue === null) {
      setError(problem);
      return;
    }
    const manual = isCrypto ? null : parsePositive(manualPrice);

    setSubmitting(true);
    setError(null);
    try {
      let saved: HoldingDto;
      if (editing) {
        const body: UpdateHoldingRequest = {
          quantity: quantityValue,
          avg_buy_price: avgValue,
          manual_price: manual,
        };
        saved = await apiRequest<HoldingDto>(`/api/holdings/${editing.id}`, "PUT", body);
      } else {
        // API contract is unchanged: the backend still receives quantity + avg_buy_price,
        // where avg_buy_price = total_invested / quantity (computed above as derivedAvg).
        const body: CreateHoldingRequest = isCrypto
          ? {
              ticker: preset?.ticker ?? "",
              name: preset?.name ?? "",
              category,
              coingecko_id: preset?.coingeckoId ?? null,
              quantity: quantityValue,
              avg_buy_price: avgValue,
            }
          : { ticker, name, category, quantity: quantityValue, avg_buy_price: avgValue, manual_price: manual };
        saved = await apiRequest<HoldingDto>("/api/holdings", "POST", body);
      }
      await refresh();
      notify({
        tone: "success",
        title: editing ? `${saved.ticker} diperbarui` : `${saved.ticker} ditambahkan`,
        description: `${formatQuantity(saved.quantity, saved.category)} @ avg ${formatUnitPrice(saved.avg_buy_price)}`,
      });
      onClose();
    } catch (requestError) {
      setError(errorMessage(requestError));
      setSubmitting(false);
    }
  };

  const ids = {
    preset: `${formId}-preset`,
    ticker: `${formId}-ticker`,
    name: `${formId}-name`,
    total: `${formId}-total`,
    quantity: `${formId}-quantity`,
    avg: `${formId}-avg`,
    manual: `${formId}-manual`,
  };

  const quantityHint =
    category === "STOCK" ? (
      <>
        Input dalam satuan lembar (1 lot = 100 lembar)
        {quantityValue !== null && <> · {formatQuantity(quantityValue, "STOCK")}</>}
      </>
    ) : category === "GOLD" ? (
      "Input dalam gram emas."
    ) : (
      "Jumlah koin yang diterima, desimal diperbolehkan (mis. 0.05)."
    );

  return (
    <Modal
      title={editing ? `Edit ${editing.ticker}` : "Add Asset"}
      description={editing ? editing.name : "Tambahkan posisi kripto, saham, atau emas ke portofolio."}
      onClose={onClose}
      dismissible={!submitting}
    >
      <form onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
        {editing ? (
          <div className="flex items-center gap-3 rounded-xl bg-neutral-50 px-4 py-3 dark:bg-neutral-950">
            <span className={`grid size-8 place-items-center rounded-full ${invertedChip}`}>
              <CategoryIcon category={editing.category} size={14} />
            </span>
            <div className="text-sm">
              <p className="font-semibold">
                {editing.ticker} <span className={`font-normal ${textMuted}`}>· {editing.category}</span>
              </p>
              <p className={`text-xs ${textMuted}`}>Harga saat ini {formatUnitPrice(editing.current_price)}</p>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">Kategori</span>
            <SegmentedControl
              ariaLabel="Kategori aset"
              options={CATEGORY_OPTIONS}
              value={category}
              onChange={(next) => {
                setCategory(next);
                setError(null);
              }}
              stretch
            />
          </div>
        )}

        {!editing && isCrypto && (
          <Field
            label="Aset kripto"
            htmlFor={ids.preset}
            hint={
              preset
                ? `Ticker ${preset.ticker} · CoinGecko ID "${preset.coingeckoId}" · harga live otomatis`
                : "Ticker, nama, dan CoinGecko ID terisi otomatis dari preset."
            }
          >
            <select
              id={ids.preset}
              value={presetId}
              onChange={(event) => setPresetId(event.target.value)}
              className={inputClass}
            >
              <option value="">Pilih aset kripto…</option>
              {CRYPTO_PRESETS.map((item) => (
                <option key={item.coingeckoId} value={item.coingeckoId}>
                  {item.ticker} — {item.name}
                </option>
              ))}
            </select>
          </Field>
        )}

        {!editing && !isCrypto && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[120px_1fr]">
            <Field label="Ticker" htmlFor={ids.ticker}>
              <input
                id={ids.ticker}
                value={ticker}
                onChange={(event) => setTicker(event.target.value.toUpperCase())}
                placeholder={category === "STOCK" ? "BBRI" : "ANTAM"}
                maxLength={20}
                autoComplete="off"
                className={inputClass}
              />
            </Field>
            <Field label="Nama aset" htmlFor={ids.name}>
              <input
                id={ids.name}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={category === "STOCK" ? "Bank Rakyat Indonesia Tbk" : "Emas Antam (gram)"}
                maxLength={100}
                autoComplete="off"
                className={inputClass}
              />
            </Field>
          </div>
        )}

        {editing ? (
          <>
            <Field label={`Quantity (${unit})`} htmlFor={ids.quantity} hint={quantityHint}>
              <input
                id={ids.quantity}
                {...numberInputProps}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              label={`Avg buy price per ${unit} (IDR)`}
              htmlFor={ids.avg}
              hint={
                quantityValue !== null && avgValue !== null
                  ? `Total cost basis ≈ ${formatIDR(quantityValue * avgValue)}`
                  : undefined
              }
            >
              <input
                id={ids.avg}
                {...numberInputProps}
                value={avgBuyPrice}
                onChange={(event) => setAvgBuyPrice(event.target.value)}
                className={inputClass}
              />
            </Field>
          </>
        ) : (
          <>
            <Field
              label="Total Uang Diinvestasikan (IDR)"
              htmlFor={ids.total}
              hint={totalValue !== null ? `= ${formatIDR(totalValue)}` : "Total modal rupiah yang dikeluarkan."}
            >
              <input
                id={ids.total}
                {...numberInputProps}
                inputMode="numeric"
                value={totalInvested}
                onChange={(event) => setTotalInvested(event.target.value)}
                placeholder="75000000"
                className={inputClass}
              />
            </Field>

            <Field label={`Jumlah Unit / Koin Didapat (${unit})`} htmlFor={ids.quantity} hint={quantityHint}>
              <input
                id={ids.quantity}
                {...numberInputProps}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                placeholder={category === "STOCK" ? "5000" : category === "GOLD" ? "10" : "0.05"}
                className={inputClass}
              />
            </Field>

            <div
              aria-live="polite"
              className="flex items-start gap-3 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3 dark:border-neutral-700 dark:bg-neutral-950"
            >
              <Calculator size={16} aria-hidden className={`mt-0.5 shrink-0 ${textMuted}`} />
              <div className="min-w-0 text-sm">
                <p className={`text-xs ${textMuted}`}>Estimasi Harga Beli Rata-Rata</p>
                {derivedAvg !== null ? (
                  <>
                    <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                      {formatUnitPrice(derivedAvg)} / {unit}
                    </p>
                    {category === "STOCK" && (
                      <p className={`text-xs ${textMuted}`}>≈ {formatUnitPrice(derivedAvg * SHARES_PER_LOT)} / lot</p>
                    )}
                  </>
                ) : (
                  <p className={textMuted}>Isi total investasi dan jumlah unit untuk menghitung.</p>
                )}
              </div>
            </div>
          </>
        )}

        {!isCrypto && (
          <Field
            label={`Harga manual per ${unit} (IDR)`}
            htmlFor={ids.manual}
            hint="Wajib. Dipakai sebagai harga pasar karena saham & emas tidak memiliki feed live."
          >
            <input
              id={ids.manual}
              {...numberInputProps}
              value={manualPrice}
              onChange={(event) => setManualPrice(event.target.value)}
              placeholder="0"
              className={inputClass}
            />
          </Field>
        )}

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
            {submitting ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah aset"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

"use client";

import { CircleAlert, Eye, EyeOff, LogIn, UserPlus, Zap } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type RefObject } from "react";

import ThemeToggle from "@/components/ThemeToggle";
import {
  alertClass,
  btnPrimary,
  btnSecondary,
  Field,
  inputClass,
  invertedChip,
  SegmentedControl,
  Spinner,
  textMuted,
} from "@/components/ui";
import {
  DEMO_ACCOUNT,
  demoLogin,
  login,
  register,
  USERS_STORAGE_KEY,
  type AuthField,
  type AuthResult,
} from "@/lib/auth";
import { errorMessage } from "@/lib/fetcher";

type Mode = "register" | "login";
type Pending = "submit" | "demo" | null;

interface AuthError {
  message: string;
  field?: AuthField;
  /** Offers a one-click switch to the other tab (e.g. "email belum terdaftar" → Daftar). */
  switchTo?: Mode;
}

const MODE_OPTIONS = [
  { value: "register", label: "Daftar Akun" },
  { value: "login", label: "Masuk" },
] as const;

/** Returning visitors land on "Masuk"; first-time visitors on "Daftar Akun". */
function initialMode(): Mode {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    const accounts: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(accounts) && accounts.length > 0 ? "login" : "register";
  } catch {
    return "register";
  }
}

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  invalid,
  inputRef,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  invalid: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid || undefined}
        placeholder="••••••••"
        className={`${inputClass} pr-10`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Sembunyikan password" : "Tampilkan password"}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center text-neutral-400 transition hover:text-neutral-900 dark:text-neutral-500 dark:hover:text-neutral-100"
      >
        {visible ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
      </button>
    </div>
  );
}

/**
 * Register / login card shown by the dashboard page when there is no active session.
 * A successful submit stores the session, and the page re-renders into the dashboard on its own.
 */
export default function AuthScreen() {
  const formId = useId();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<AuthError | null>(null);
  const [pending, setPending] = useState<Pending>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const isRegister = mode === "register";

  // Only called from event handlers (refs must not be read during render).
  const focusField = (field: AuthField) => {
    const target = field === "name" ? nameRef : field === "email" ? emailRef : passwordRef;
    target.current?.focus();
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setPassword("");
  };

  const handleResult = (result: AuthResult) => {
    if (result.ok) return; // Session is stored; the page swaps to the dashboard.
    setError({
      message: result.error,
      field: result.field,
      switchTo:
        result.reason === "not-registered" ? "register" : result.reason === "already-registered" ? "login" : undefined,
    });
    if (result.field) focusField(result.field);
    setPending(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setPending("submit");
    setError(null);
    try {
      handleResult(isRegister ? await register({ name, email, password }) : await login({ email, password }));
    } catch (failure) {
      setError({ message: errorMessage(failure) });
      setPending(null);
    }
  };

  const runDemoLogin = async () => {
    if (pending) return;
    setPending("demo");
    setError(null);
    try {
      handleResult(await demoLogin());
    } catch (failure) {
      setError({ message: errorMessage(failure) });
      setPending(null);
    }
  };

  const ids = {
    name: `${formId}-name`,
    email: `${formId}-email`,
    password: `${formId}-password`,
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-neutral-50 px-4 py-12 dark:bg-neutral-950">
      <ThemeToggle className="absolute right-4 top-4 size-9" />

      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className={`grid size-12 place-items-center rounded-full text-sm font-bold tracking-wider ${invertedChip}`}>
            WR
          </span>
          <p className="mt-4 text-lg font-bold tracking-[0.28em] text-neutral-900 dark:text-neutral-100">WHITEROCK</p>
          <p className={`text-xs ${textMuted}`}>Institutional Terminal</p>
        </div>

        <section
          aria-labelledby="auth-heading"
          className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-none"
        >
          <SegmentedControl
            ariaLabel="Pilih daftar atau masuk"
            options={MODE_OPTIONS}
            value={mode}
            onChange={switchMode}
            stretch
          />

          <h1 id="auth-heading" className="mt-5 text-base font-semibold tracking-tight">
            {isRegister ? "Buat akun terminal" : "Masuk ke terminal"}
          </h1>
          <p className={`mt-1 text-sm ${textMuted}`}>
            {isRegister
              ? "Daftar sekali, lalu langsung masuk ke dashboard portofolio."
              : "Pantau portofolio multi-aset secara real-time."}
          </p>

          <form onSubmit={(event) => void submit(event)} noValidate className="mt-5 space-y-4">
            {isRegister && (
              <Field label="Nama Lengkap" htmlFor={ids.name}>
                <input
                  ref={nameRef}
                  id={ids.name}
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  aria-invalid={error?.field === "name" || undefined}
                  placeholder="Nama sesuai identitas"
                  maxLength={80}
                  className={inputClass}
                />
              </Field>
            )}

            <Field label="Email" htmlFor={ids.email}>
              <input
                ref={emailRef}
                id={ids.email}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={error?.field === "email" || undefined}
                placeholder="nama@perusahaan.com"
                maxLength={120}
                className={inputClass}
              />
            </Field>

            <Field label="Password" htmlFor={ids.password}>
              <PasswordInput
                id={ids.password}
                value={password}
                onChange={setPassword}
                autoComplete={isRegister ? "new-password" : "current-password"}
                invalid={error?.field === "password"}
                inputRef={passwordRef}
              />
            </Field>

            {error && (
              <div role="alert" className={alertClass}>
                <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p>{error.message}</p>
                  {error.switchTo && (
                    <button
                      type="button"
                      onClick={() => switchMode(error.switchTo ?? "login")}
                      className="mt-1 text-xs font-semibold underline underline-offset-2"
                    >
                      {error.switchTo === "register" ? "Daftar akun sekarang" : "Pindah ke Masuk"}
                    </button>
                  )}
                </div>
              </div>
            )}

            <button type="submit" disabled={pending !== null} className={`${btnPrimary} w-full py-2.5`}>
              {pending === "submit" ? (
                <Spinner />
              ) : isRegister ? (
                <UserPlus size={16} aria-hidden />
              ) : (
                <LogIn size={16} aria-hidden />
              )}
              {pending === "submit" ? "Memproses..." : isRegister ? "Daftar & Masuk" : "Masuk"}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3" aria-hidden>
            <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
            <span className="text-[11px] uppercase tracking-wider text-neutral-400 dark:text-neutral-500">atau</span>
            <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
          </div>

          <button
            type="button"
            onClick={() => void runDemoLogin()}
            disabled={pending !== null}
            className={`${btnSecondary} w-full py-2.5`}
          >
            {pending === "demo" ? <Spinner /> : <Zap size={16} aria-hidden />}
            {pending === "demo" ? "Masuk..." : "1-Click Demo Login"}
          </button>
          <p className={`mt-2 text-center text-[11px] ${textMuted}`}>
            Akun demo: {DEMO_ACCOUNT.email} / {DEMO_ACCOUNT.password}
          </p>
        </section>

        <p className="mt-6 text-center text-[11px] leading-relaxed text-neutral-400 dark:text-neutral-500">
          Akun disimpan di browser ini (localStorage, password di-hash). Mode demo, bukan autentikasi production.
        </p>
      </div>
    </main>
  );
}

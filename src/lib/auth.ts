// Speedrun register/login stored entirely in this browser's localStorage (no user table).
//
// NOT real security: accounts live client-side, anyone with access to this browser profile can
// read or edit them, and the /api routes are not protected (all accounts see the same portfolio).
// Passwords are stored as salted PBKDF2 hashes so a reused real password is never kept in
// plaintext. Replace with server-side auth before any non-demo use.

export interface SessionUser {
  name: string;
  email: string;
  /** ISO-8601 timestamp. */
  loggedInAt: string;
}

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  /** Hex PBKDF2-SHA256 hash of the password. */
  passwordHash: string;
  /** Hex random salt. */
  salt: string;
  /** ISO-8601 timestamp. */
  createdAt: string;
}

export type AuthField = "name" | "email" | "password";

export type AuthResult =
  | { ok: true; user: SessionUser }
  | { ok: false; error: string; field?: AuthField; reason?: "not-registered" | "already-registered" };

export const USERS_STORAGE_KEY = "whiterock_users";
export const CURRENT_USER_STORAGE_KEY = "whiterock_current_user";

/** Created on first use of "1-Click Demo Login" (or when its email logs in for the first time). */
export const DEMO_ACCOUNT = {
  name: "Admin Terminal",
  email: "admin@whiterock.io",
  password: "whiterock123",
} as const;

const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------------------------------------------------------------------------
// Password hashing
// ---------------------------------------------------------------------------

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

async function hashPassword(password: string, saltHex: string): Promise<string> {
  // crypto.subtle only exists in secure contexts (https:// or http://localhost).
  if (!globalThis.crypto?.subtle) {
    throw new Error("Browser ini tidak mendukung Web Crypto. Buka aplikasi lewat localhost atau HTTPS.");
  }
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: fromHex(saltHex), iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return toHex(bits);
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

function isStoredAccount(value: unknown): value is StoredAccount {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return ["id", "name", "email", "passwordHash", "salt", "createdAt"].every(
    (key) => typeof record[key] === "string",
  );
}

function readAccounts(): StoredAccount[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(USERS_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isStoredAccount) : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: StoredAccount[]): void {
  localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(accounts));
}

function startSession(account: Pick<StoredAccount, "name" | "email">): SessionUser {
  const user: SessionUser = { name: account.name, email: account.email, loggedInAt: new Date().toISOString() };
  localStorage.setItem(CURRENT_USER_STORAGE_KEY, JSON.stringify(user));
  notifyListeners();
  return user;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(normalizeEmail(email));
}

async function createAccount(name: string, email: string, password: string): Promise<StoredAccount> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(SALT_BYTES)));
  const account: StoredAccount = {
    id: crypto.randomUUID?.() ?? `${Date.now()}-${salt.slice(0, 8)}`,
    name,
    email,
    passwordHash: await hashPassword(password, salt),
    salt,
    createdAt: new Date().toISOString(),
  };
  // Re-read after the async hash so a concurrent registration in another tab isn't overwritten.
  writeAccounts([...readAccounts().filter((a) => a.email !== email), account]);
  return account;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function register(input: { name: string; email: string; password: string }): Promise<AuthResult> {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);

  if (name === "") return { ok: false, field: "name", error: "Nama lengkap wajib diisi." };
  if (email === "") return { ok: false, field: "email", error: "Email wajib diisi." };
  if (!isValidEmail(email)) return { ok: false, field: "email", error: "Format email tidak valid." };
  if (input.password === "") return { ok: false, field: "password", error: "Password wajib diisi." };
  if (readAccounts().some((account) => account.email === email)) {
    return {
      ok: false,
      field: "email",
      reason: "already-registered",
      error: "Email sudah terdaftar. Silakan masuk.",
    };
  }

  const account = await createAccount(name, email, input.password);
  return { ok: true, user: startSession(account) };
}

export async function login(input: { email: string; password: string }): Promise<AuthResult> {
  const email = normalizeEmail(input.email);
  if (email === "") return { ok: false, field: "email", error: "Email wajib diisi." };
  if (input.password === "") return { ok: false, field: "password", error: "Password wajib diisi." };

  let account = readAccounts().find((a) => a.email === email);
  if (!account && email === DEMO_ACCOUNT.email) {
    // Let the advertised demo credentials work even before "1-Click Demo Login" was used.
    account = await createAccount(DEMO_ACCOUNT.name, DEMO_ACCOUNT.email, DEMO_ACCOUNT.password);
  }
  if (!account) {
    return {
      ok: false,
      field: "email",
      reason: "not-registered",
      error: "Email belum terdaftar. Daftar akun terlebih dahulu.",
    };
  }
  if ((await hashPassword(input.password, account.salt)) !== account.passwordHash) {
    return { ok: false, field: "password", error: "Password salah." };
  }
  return { ok: true, user: startSession(account) };
}

/** Logs in as the demo account, creating it on first use. */
export async function demoLogin(): Promise<AuthResult> {
  const existing = readAccounts().find((a) => a.email === DEMO_ACCOUNT.email);
  if (existing) return login({ email: DEMO_ACCOUNT.email, password: DEMO_ACCOUNT.password });
  const account = await createAccount(DEMO_ACCOUNT.name, DEMO_ACCOUNT.email, DEMO_ACCOUNT.password);
  return { ok: true, user: startSession(account) };
}

/** Ends the session only; registered accounts stay in whiterock_users. */
export function logout(): void {
  try {
    localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
  } catch {
    // Storage unavailable: nothing persisted to clear.
  }
  notifyListeners();
}

// ---------------------------------------------------------------------------
// Session store for useSyncExternalStore
// ---------------------------------------------------------------------------

/** Raw stored value. Strings are stable snapshots (no re-render loop). */
export function getSessionSnapshot(): string | null {
  try {
    return localStorage.getItem(CURRENT_USER_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** `undefined` = unknown during server render and hydration; localStorage is read only after. */
export function getServerSessionSnapshot(): string | null | undefined {
  return undefined;
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  // Logging in/out in one tab updates the others.
  const onStorage = (event: StorageEvent) => {
    if (event.key === CURRENT_USER_STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function parseSession(raw: string | null): SessionUser | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === "object" && value !== null) {
      const { name, email, loggedInAt } = value as Record<string, unknown>;
      if (typeof name === "string" && typeof email === "string" && typeof loggedInAt === "string") {
        return { name, email, loggedInAt };
      }
    }
  } catch {
    // Corrupt value: treat as logged out.
  }
  return null;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

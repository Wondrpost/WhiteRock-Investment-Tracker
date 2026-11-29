// Light/dark theme persistence (no React import, so the server layout can use the init script).

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "whiterock-theme";

/**
 * Runs in <head> before first paint: applies the saved theme (or the OS preference when nothing
 * is saved) so dark-mode users never see a light flash.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.classList.toggle("dark",t==="dark")}catch(e){}})()`;

const listeners = new Set<() => void>();

export function getThemeSnapshot(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/** Server render always assumes light; the client snapshot takes over right after hydration. */
export function getServerThemeSnapshot(): Theme {
  return "light";
}

export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable (private mode); the theme still applies for this page view.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  // Keep other open tabs in sync when the theme is toggled elsewhere.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY) return;
    document.documentElement.classList.toggle("dark", event.newValue === "dark");
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

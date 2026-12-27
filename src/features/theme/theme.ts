export type ThemePreference = "system" | "light" | "dark";

export const THEME_STORAGE_KEY = "planner-theme";

/** Shows a theme and remembers it on this device for the next first paint. */
export function applyTheme(preference: ThemePreference) {
  const systemIsDark = matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = preference === "dark" || (preference === "system" && systemIsDark);
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Storage can be blocked; the theme still applies to this visit.
  }
}

export function storedTheme(): ThemePreference | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === "light" || value === "dark" || value === "system" ? value : null;
  } catch {
    return null;
  }
}

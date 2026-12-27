/** Address parameters that point to one item, as notifications do. */
export const DEEP_LINKS = ["plan", "task", "reminder", "note", "sticky", "date"];

/** The path if it stays inside the app, or the home page. */
export function safePath(path: string | null | undefined) {
  if (!path?.startsWith("/")) return "/";
  try {
    const url = new URL(path, "http://app.invalid");
    return url.origin === "http://app.invalid" ? url.pathname + url.search : "/";
  } catch {
    return "/";
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Without a project, the app runs as a preview with invented content. */
export const isSupabaseConfigured = Boolean(url && key);

export function supabaseConfig() {
  if (!url || !key) throw new Error("Supabase is not configured. See docs/SETUP.md.");
  return { url, key };
}

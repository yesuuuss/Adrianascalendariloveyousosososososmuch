import { createBrowserClient } from "@supabase/ssr";
import { supabaseConfig } from "./config";

/** createBrowserClient returns the same client every time in the browser. */
export function browserSupabase() {
  const { url, key } = supabaseConfig();
  return createBrowserClient(url, key);
}

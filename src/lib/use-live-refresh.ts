"use client";

import { useEffect } from "react";

const EVERY = 30_000;

/**
 * Calls `refresh` when something may have changed on another device: every 30
 * seconds, and when the person comes back to the app.
 *
 * This is the one place phase 8 changes to make sync instant. Supabase
 * Realtime will only say "something changed", and each feature will load its
 * data again through the same permissions, exactly as it does now.
 */
export function useLiveRefresh(enabled: boolean, refresh: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const run = () => document.visibilityState === "visible" && refresh();
    const timer = setInterval(run, EVERY);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("focus", run);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("focus", run);
    };
  }, [enabled, refresh]);
}

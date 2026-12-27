"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { THEME_STORAGE_KEY } from "./theme-script";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export function ThemeToggle() {
  const isDark = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme === "dark",
    () => false,
  );

  function toggle() {
    const next = isDark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage can be blocked; the theme still applies to this visit.
    }
  }

  const Icon = isDark ? Sun : Moon;
  const label = isDark ? "Usar modo claro" : "Usar modo oscuro";
  return (
    <button type="button" onClick={toggle} aria-label={label} title={label}
      className="grid size-11 place-items-center rounded-full text-ink-soft hover:bg-well hover:text-ink">
      <Icon size={20} aria-hidden />
    </button>
  );
}

"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { usePlanner } from "@/components/shell/planner-provider";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export function ThemeToggle() {
  const { setTheme } = usePlanner();
  const isDark = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme === "dark",
    () => false,
  );

  const Icon = isDark ? Sun : Moon;
  const label = isDark ? "Usar modo claro" : "Usar modo oscuro";
  return (
    <button type="button" onClick={() => setTheme(isDark ? "light" : "dark")} aria-label={label} title={label}
      className="grid size-11 place-items-center rounded-full text-ink-soft hover:bg-well hover:text-ink">
      <Icon size={20} aria-hidden />
    </button>
  );
}

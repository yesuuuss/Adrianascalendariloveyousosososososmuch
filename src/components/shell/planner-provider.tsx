"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { PlannerData } from "@/features/account/planner-data";
import { applyTheme, storedTheme, type ThemePreference } from "@/features/theme/theme";
import { browserSupabase } from "@/lib/supabase/browser";

type Planner = PlannerData & {
  hidden: ReadonlySet<string>;
  toggleCalendar: (id: string) => void;
  setTheme: (theme: ThemePreference) => void;
};

const PlannerContext = createContext<Planner | null>(null);

export function usePlanner() {
  const value = useContext(PlannerContext);
  if (!value) throw new Error("usePlanner needs PlannerProvider");
  return value;
}

export function PlannerProvider({ data, children }: { data: PlannerData; children: ReactNode }) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set(data.hiddenCalendarIds));
  const [theme, setThemeState] = useState(data.theme);

  // The account's theme wins over the one remembered on this device.
  useEffect(() => {
    if (!data.isPreview) applyTheme(data.theme);
    else applyTheme(storedTheme() ?? "system");
  }, [data.isPreview, data.theme]);

  // Reminders follow the person when they travel.
  useEffect(() => {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (data.isPreview || here === data.timeZone) return;
    void browserSupabase().from("user_settings").update({ time_zone: here }).eq("user_id", data.me.id).then();
  }, [data.isPreview, data.timeZone, data.me.id]);

  function setCalendarHidden(id: string, isHidden: boolean) {
    setHidden((current) => {
      const next = new Set(current);
      if (isHidden) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function toggleCalendar(id: string) {
    const isHidden = !hidden.has(id);
    setCalendarHidden(id, isHidden);
    if (data.isPreview) return;
    const { error } = await browserSupabase()
      .from("calendar_visibility")
      .upsert({ user_id: data.me.id, calendar_id: id, is_visible: !isHidden });
    if (error) setCalendarHidden(id, !isHidden);
  }

  async function setTheme(next: ThemePreference) {
    setThemeState(next);
    applyTheme(next);
    if (data.isPreview) return;
    // If this fails the theme still holds on this device until the next load.
    await browserSupabase().from("user_settings").update({ theme: next }).eq("user_id", data.me.id);
  }

  return <PlannerContext value={{ ...data, theme, hidden, toggleCalendar, setTheme }}>{children}</PlannerContext>;
}

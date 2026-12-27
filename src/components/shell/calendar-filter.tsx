"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { SharingMark } from "@/components/ui/sharing-mark";
import { demoCalendars } from "@/demo/demo-data";

type CalendarFilter = { hidden: ReadonlySet<string>; toggle: (id: string) => void };

const CalendarFilterContext = createContext<CalendarFilter | null>(null);

export function useCalendarFilter() {
  const value = useContext(CalendarFilterContext);
  if (!value) throw new Error("useCalendarFilter needs CalendarFilterProvider");
  return value;
}

export function CalendarFilterProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

  function toggle(id: string) {
    setHidden((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  return <CalendarFilterContext value={{ hidden, toggle }}>{children}</CalendarFilterContext>;
}

export function CalendarList() {
  const { hidden, toggle } = useCalendarFilter();
  return (
    <ul>
      {demoCalendars.map((calendar) => {
        const visible = !hidden.has(calendar.id);
        return (
          <li key={calendar.id}>
            <button type="button" aria-pressed={visible} onClick={() => toggle(calendar.id)}
              className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-well max-lg:min-h-11">
              <span className="size-3 shrink-0 rounded-full border-2"
                style={{ borderColor: calendar.color, background: visible ? calendar.color : "transparent" }} />
              <span className={`flex-1 truncate ${visible ? "" : "text-ink-soft line-through"}`}>
                <span aria-hidden>{calendar.emoji}</span> {calendar.name}
              </span>
              <SharingMark shared={calendar.shared} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

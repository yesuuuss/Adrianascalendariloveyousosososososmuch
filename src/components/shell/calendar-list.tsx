"use client";

import { SharingMark } from "@/components/ui/sharing-mark";
import { usePlanner } from "./planner-provider";

export function CalendarList() {
  const { calendars, hidden, toggleCalendar } = usePlanner();
  return (
    <ul>
      {calendars.map((calendar) => {
        const visible = !hidden.has(calendar.id);
        return (
          <li key={calendar.id}>
            <button type="button" aria-pressed={visible} onClick={() => toggleCalendar(calendar.id)}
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

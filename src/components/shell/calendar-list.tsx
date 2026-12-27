"use client";

import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { SharingMark } from "@/components/ui/sharing-mark";
import type { PlannerCalendar } from "@/features/account/planner-data";
import { CalendarForm } from "@/features/calendar/calendar-form";
import { usePlanner } from "./planner-provider";

export function CalendarList() {
  const { calendars, hidden, toggleCalendar, isPreview } = usePlanner();
  const [form, setForm] = useState<{ calendar?: PlannerCalendar } | null>(null);
  return (
    <section aria-label="Calendars">
      <div className="flex items-center justify-between pl-3">
        <h2 className="text-sm font-semibold">Calendars</h2>
        {!isPreview && (
          <button type="button" aria-label="New calendar" title="New calendar" onClick={() => setForm({})}
            className="grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-well hover:text-accent max-lg:size-11">
            <Plus size={16} aria-hidden />
          </button>
        )}
      </div>
      <ul>
        {calendars.map((calendar) => {
          const visible = !hidden.has(calendar.id);
          return (
            <li key={calendar.id} className="group relative flex items-center rounded-lg hover:bg-well">
              <button type="button" aria-pressed={visible} title={calendar.description || undefined} onClick={() => toggleCalendar(calendar.id)}
                className="flex min-h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg pr-1 pl-3 text-left text-sm max-lg:min-h-11">
                <span className="size-3 shrink-0 rounded-full border-2"
                  style={{ borderColor: calendar.color, background: visible ? calendar.color : "transparent" }} />
                <span className={`min-w-0 flex-1 truncate ${visible ? "" : "text-ink-soft line-through"}`}>
                  <span aria-hidden>{calendar.emoji}</span> {calendar.name}
                </span>
                <SharingMark shared={calendar.shared} />
              </button>
              {isPreview || calendar.preset === "cycle" ? (
                <span className="shrink-0 max-lg:w-11" />
              ) : (
                <button type="button" aria-label={`Edit ${calendar.name}`} onClick={() => setForm({ calendar })}
                  className="grid shrink-0 place-items-center rounded-lg text-ink-soft hover:text-accent max-lg:size-11 lg:absolute lg:right-0 lg:h-9 lg:w-8 lg:bg-well lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100">
                  <Pencil size={14} aria-hidden />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {form && <CalendarForm calendar={form.calendar} onClose={() => setForm(null)} />}
    </section>
  );
}

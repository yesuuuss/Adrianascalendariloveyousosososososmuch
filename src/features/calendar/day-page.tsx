"use client";

import { isToday, setHours, startOfDay } from "date-fns";
import { MapPin, Plus } from "lucide-react";
import { longDate } from "@/lib/dates";
import { PrivacyMark, useEventLook } from "./event-look";
import { useEvents } from "./events-provider";
import { timeRange } from "./format";
import type { Occurrence } from "./types";

/** Next full hour today, 9:00 on any other day. */
export function suggestedStart(day: Date) {
  const now = new Date();
  return setHours(startOfDay(day), isToday(day) ? Math.min(23, now.getHours() + 1) : 9);
}

/** The page of one day: everything about each plan, without opening it. */
export function DayPage({ day, occurrences }: { day: Date; occurrences: Occurrence[] }) {
  const { create } = useEvents();
  return (
    <section aria-label={`Plans for ${longDate(day)}`}>
      <h2 className="text-xl font-bold tracking-tight">{isToday(day) ? "Today" : longDate(day)}</h2>
      {isToday(day) && <p className="text-sm text-ink-soft">{longDate(day)}</p>}
      {occurrences.length === 0 ? (
        <p className="mt-4 text-ink-soft">Nothing planned. Día libre, or time for a date?</p>
      ) : (
        <OccurrenceList occurrences={occurrences} detailed />
      )}
      <button type="button" onClick={() => create(suggestedStart(day))}
        className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line font-medium text-ink-soft hover:border-accent hover:text-accent max-lg:hidden">
        <Plus size={18} aria-hidden /> Add a plan
      </button>
    </section>
  );
}

export function OccurrenceList({ occurrences, detailed = false }: { occurrences: Occurrence[]; detailed?: boolean }) {
  const { open } = useEvents();
  const lookOf = useEventLook();
  return (
    <ul className="mt-3 space-y-2">
      {occurrences.map((occurrence) => {
        const { calendar, color, shared, style } = lookOf(occurrence.event);
        return (
          <li key={occurrence.key}>
            <button type="button" onClick={() => open(occurrence)} style={style} className="flex min-h-14 w-full gap-3 rounded-xl border p-3 text-left hover:opacity-85">
              <span className="w-1 shrink-0 rounded-full" style={{ background: color }} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words"><span aria-hidden>{calendar?.emoji}</span> {occurrence.title}</span>
                <span className="block text-sm text-ink-soft tabular-nums">{timeRange(occurrence)}</span>
                {occurrence.location && (
                  <span className="mt-0.5 flex items-center gap-1 text-sm text-ink-soft"><MapPin size={13} aria-hidden className="shrink-0" /> <span className="truncate">{occurrence.location}</span></span>
                )}
                {detailed && occurrence.notes && <span className="mt-1.5 line-clamp-3 text-sm whitespace-pre-wrap">{occurrence.notes}</span>}
              </span>
              <span className="pt-1"><PrivacyMark shared={shared} /></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

"use client";

import { isToday } from "date-fns";
import { Plus } from "lucide-react";
import { longDate, relativeDay } from "@/lib/dates";
import { OccurrenceList, suggestedStart } from "./day-page";
import { useEvents } from "./events-provider";
import { occurrencesOn } from "./occurrences";
import type { Occurrence } from "./types";

type Props = { days: Date[]; occurrences: Occurrence[]; now: Date; skipEmpty?: boolean };

/** Days one under another, like the week page of a paper planner. */
export function DayList({ days, occurrences, now, skipEmpty = false }: Props) {
  const { create } = useEvents();
  const pages = days.map((day) => ({ day, plans: occurrencesOn(occurrences, day) })).filter(({ plans }) => !skipEmpty || plans.length > 0);
  if (pages.length === 0) return <p className="py-6 text-ink-soft">Nothing here yet. ¿Qué hacemos?</p>;
  return (
    <div className="divide-y divide-line">
      {pages.map(({ day, plans }) => (
        <section key={day.getTime()} className="grid gap-x-8 py-4 md:grid-cols-[13rem_1fr]">
          <div className="flex items-start justify-between gap-2">
            <h2 className={`font-semibold ${isToday(day) ? "text-accent" : ""}`}>
              {longDate(day)}
              {skipEmpty && <span className="block text-sm font-normal text-ink-soft">{relativeDay(day, now)}</span>}
            </h2>
            <button type="button" onClick={() => create(suggestedStart(day))} aria-label={`Add a plan on ${longDate(day)}`}
              className="-my-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-well hover:text-accent">
              <Plus size={18} aria-hidden />
            </button>
          </div>
          <div className="max-w-2xl md:-mt-3">{plans.length > 0 && <OccurrenceList occurrences={plans} />}</div>
        </section>
      ))}
    </div>
  );
}

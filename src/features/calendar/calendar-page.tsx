"use client";

import { addDays, addMonths, format, startOfDay, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/form";
import { longDate } from "@/lib/dates";
import { useNow } from "@/lib/use-now";
import { DayList } from "./day-list";
import { DayPage, suggestedStart } from "./day-page";
import { useEvents, useOccurrences } from "./events-provider";
import { weekTitle } from "./format";
import { MonthView, monthGrid } from "./month-view";
import { dayKey, fromDayKey, occurrencesOn } from "./occurrences";
import { TimeGrid } from "./time-grid";
import type { Occurrence } from "./types";

const VIEWS = ["month", "week", "day", "agenda"] as const;
type View = (typeof VIEWS)[number];
const LABELS: Record<View, string> = { month: "Month", week: "Week", day: "Day", agenda: "Agenda" };
const AGENDA_DAYS = 30;

const listDays = (first: Date, count: number) => Array.from({ length: count }, (_, index) => addDays(first, index));

function rangeOf(view: View, cursor: Date) {
  if (view === "month") {
    const { first, end } = monthGrid(cursor);
    return { from: first, to: end, title: format(cursor, "MMMM yyyy") };
  }
  if (view === "week") {
    const from = startOfWeek(cursor);
    return { from, to: addDays(from, 7), title: weekTitle(from) };
  }
  if (view === "day") return { from: cursor, to: addDays(cursor, 1), title: longDate(cursor) };
  return { from: cursor, to: addDays(cursor, AGENDA_DAYS), title: `From ${format(cursor, "MMM d, yyyy")}` };
}

const step = (view: View, cursor: Date, direction: 1 | -1) =>
  view === "month" ? addMonths(cursor, direction) : addDays(cursor, direction * { week: 7, day: 1, agenda: AGENDA_DAYS }[view]);

export function CalendarPage() {
  const now = useNow();
  // The server does not know which day it is for this person.
  if (!now) return <div className="min-h-[60dvh]" aria-busy />;
  return <Calendar now={now} />;
}

/** View and date live in the address, so back, reload and links work. */
function Calendar({ now }: { now: Date }) {
  const params = useSearchParams();
  const { create, status, retry } = useEvents();
  const view = VIEWS.find((name) => name === params.get("view")) ?? "month";
  const date = params.get("date") ?? "";
  const parsed = /^\d{4}-\d\d-\d\d$/.test(date) ? fromDayKey(date) : null;
  const cursor = parsed && dayKey(parsed) === date ? parsed : startOfDay(now);
  const { from, to, title } = rangeOf(view, cursor);
  const occurrences = useOccurrences(from, to);

  function go(nextView: View, nextDate: Date) {
    window.history.pushState(null, "", `/calendar?view=${nextView}&date=${dayKey(nextDate)}`);
  }

  return (
    <div className="flex flex-col p-4 pb-20 sm:p-6 lg:h-[calc(100dvh-2rem)] lg:p-8">
      <header className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight lg:text-3xl" aria-live="polite">{title}</h1>
        <div className="flex items-center">
          <IconButton label="Previous" onClick={() => go(view, step(view, cursor, -1))}><ChevronLeft size={20} aria-hidden /></IconButton>
          <button type="button" onClick={() => go(view, now)} className="min-h-11 rounded-xl px-3 font-semibold hover:bg-well">Today</button>
          <IconButton label="Next" onClick={() => go(view, step(view, cursor, 1))}><ChevronRight size={20} aria-hidden /></IconButton>
        </div>
        <div role="group" aria-label="View" className="grid w-full grid-cols-4 rounded-xl bg-well p-1 sm:w-auto">
          {VIEWS.map((name) => (
            <button key={name} type="button" aria-pressed={view === name} onClick={() => go(name, cursor)}
              className={`min-h-9 rounded-lg px-3.5 text-sm max-lg:min-h-11 ${view === name ? "bg-sheet font-semibold text-accent" : "text-ink-soft hover:text-ink"}`}>
              {LABELS[name]}
            </button>
          ))}
        </div>
        <Button type="button" onClick={() => create(suggestedStart(cursor))} className="gap-2 max-lg:hidden"><Plus size={18} aria-hidden /> New plan</Button>
      </header>

      <LinkedPlan occurrences={useOccurrences(addDays(cursor, -31), addDays(cursor, 32))} day={dayKey(cursor)} />
      {status === "failed" && (
        <p role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-accent-soft px-4 py-2 text-sm font-medium">
          Couldn&apos;t load your plans. Check your connection.
          <button type="button" onClick={retry} className="min-h-11 font-bold text-accent underline underline-offset-4">Try again</button>
        </p>
      )}

      <div className="flex min-h-0 flex-1 flex-col" aria-busy={status === "loading"}>
        {view === "month" && (
          <WithDayPage day={cursor} occurrences={occurrencesOn(occurrences, cursor)}>
            <MonthView cursor={cursor} occurrences={occurrences} onSelect={(day) => go("month", day)} />
          </WithDayPage>
        )}
        {view === "week" && (
          <>
            <div className="hidden min-h-0 flex-1 lg:flex">
              <TimeGrid days={listDays(from, 7)} occurrences={occurrences} onSelect={(day) => go("day", day)} />
            </div>
            <div className="lg:hidden"><DayList days={listDays(from, 7)} occurrences={occurrences} now={now} /></div>
          </>
        )}
        {view === "day" && (
          <WithDayPage day={cursor} occurrences={occurrences} onlyWide>
            <div className="flex h-[calc(100dvh-17rem)] min-h-80 lg:h-auto lg:min-h-0 lg:flex-1">
              <TimeGrid key={cursor.getTime()} days={[cursor]} occurrences={occurrences} />
            </div>
          </WithDayPage>
        )}
        {view === "agenda" && (
          <div className="min-h-0 flex-1 lg:overflow-y-auto">
            <DayList days={listDays(from, AGENDA_DAYS)} occurrences={occurrences} now={now} skipEmpty />
          </div>
        )}
      </div>

      <button type="button" aria-label="New plan" onClick={() => create(suggestedStart(cursor))}
        className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 grid size-14 place-items-center rounded-2xl bg-accent text-on-accent shadow-lg lg:hidden">
        <Plus size={26} aria-hidden />
      </button>
    </div>
  );
}

/** A tapped notification opens its plan. */
function LinkedPlan({ occurrences, day }: { occurrences: Occurrence[]; day: string }) {
  const params = useSearchParams();
  const { open, status } = useEvents();
  const id = params.get("plan");
  // A moved day of a series keeps its original date in the link.
  const plan = occurrences.find(({ event, occurrenceOn }) => event.id === id && (occurrenceOn === null || occurrenceOn === day));

  useEffect(() => {
    if (!plan) return;
    open(plan);
    window.history.replaceState(null, "", `/calendar?view=day&date=${dayKey(plan.start)}`);
  }, [plan, open]);

  if (!id || plan || status !== "ready") return null;
  return <p role="status" className="mb-4 rounded-xl bg-well px-4 py-3 text-sm">That plan isn&apos;t here anymore, or its calendar is turned off.</p>;
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-label={label} onClick={onClick} className="grid size-11 place-items-center rounded-xl hover:bg-well">{children}</button>;
}

/** Two pages of the planner: the calendar, and the day that is selected. */
function WithDayPage({ day, occurrences, onlyWide = false, children }: { day: Date; occurrences: ReturnType<typeof useOccurrences>; onlyWide?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col xl:flex-row xl:gap-8">
      <div className="flex min-h-0 min-w-0 flex-col lg:flex-1">{children}</div>
      <aside className={`shrink-0 pt-6 xl:w-80 xl:overflow-y-auto xl:border-l xl:border-line xl:pt-0 xl:pl-8 ${onlyWide ? "max-xl:hidden" : "lg:max-xl:max-h-64 lg:max-xl:overflow-y-auto"}`}>
        <DayPage day={day} occurrences={occurrences} />
      </aside>
    </div>
  );
}

"use client";

import { addDays, format, isSameDay, isSameMonth, isToday, startOfMonth, startOfWeek } from "date-fns";
import { useState } from "react";
import { longDate } from "@/lib/dates";
import { PrivacyMark, useEventLook } from "./event-look";
import { useEvents } from "./events-provider";
import { dayKey, fromDayKey, occurrencesOn } from "./occurrences";
import { addDaysTo, daysBetween } from "./recurrence";
import type { Occurrence } from "./types";
import { useDrag } from "./use-drag";

const VISIBLE = 3;

/** First day of the grid and how many weeks it needs. */
export function monthGrid(cursor: Date) {
  const first = startOfWeek(startOfMonth(cursor));
  const weeks = isSameMonth(addDays(first, 35), cursor) ? 6 : 5;
  return { first, weeks, end: addDays(first, weeks * 7) };
}

/** Same hours, a number of days away. */
function shiftDays({ start, end }: Occurrence, days: number) {
  const shift = (date: Date) => {
    const moved = fromDayKey(addDaysTo(dayKey(date), days));
    moved.setHours(date.getHours(), date.getMinutes());
    return moved;
  };
  return [shift(start), shift(end)] as const;
}

type Props = { cursor: Date; occurrences: Occurrence[]; onSelect: (day: Date) => void };

export function MonthView({ cursor, occurrences, onSelect }: Props) {
  const { move } = useEvents();
  const { surface, begin } = useDrag<HTMLDivElement>();
  const [drag, setDrag] = useState<{ key: string; days: number } | null>(null);
  const { first, weeks } = monthGrid(cursor);
  const days = Array.from({ length: weeks * 7 }, (_, index) => addDays(first, index));

  const shown = occurrences.map((occurrence) => {
    if (occurrence.key !== drag?.key) return occurrence;
    const [start, end] = shiftDays(occurrence, drag.days);
    return { ...occurrence, start, end };
  });

  function startDrag(event: React.PointerEvent, occurrence: Occurrence, from: Date) {
    let days = 0;
    begin(event, {
      onMove(x, y) {
        const target = document.elementsFromPoint(x, y).find((element): element is HTMLElement => element instanceof HTMLElement && "day" in element.dataset);
        if (target) days = daysBetween(dayKey(from), target.dataset.day!);
        setDrag({ key: occurrence.key, days });
      },
      onDrop() {
        void move(occurrence, ...shiftDays(occurrence, days));
        setDrag(null);
      },
      onCancel: () => setDrag(null),
    });
  }

  return (
    <div ref={surface} className="flex min-h-0 flex-1 flex-col">
      <div className="grid grid-cols-7 pb-1.5 text-center text-sm text-ink-soft" aria-hidden>
        {days.slice(0, 7).map((day) => <span key={day.getTime()}>{format(day, "EEE")}</span>)}
      </div>
      <div className="grid flex-1 auto-rows-fr grid-cols-7 border-t border-l border-line">
        {days.map((day) => {
          const plans = occurrencesOn(shown, day);
          const selected = isSameDay(day, cursor);
          return (
            <div key={day.getTime()} data-day={dayKey(day)} onClick={() => onSelect(day)}
              className={`min-h-14 min-w-0 cursor-pointer border-r border-b border-line p-1 lg:min-h-24 ${isSameMonth(day, cursor) ? "" : "text-ink-soft"} ${selected ? "bg-accent-soft/60" : ""}`}>
              <button type="button" aria-pressed={selected}
                aria-label={`${longDate(day)}, ${plans.length === 1 ? "1 plan" : `${plans.length} plans`}`}
                className={`mx-auto grid size-8 place-items-center rounded-full text-sm tabular-nums lg:mx-0 lg:size-7 ${isToday(day) ? "bg-accent font-bold text-on-accent" : selected ? "font-bold" : ""}`}>
                {format(day, "d")}
              </button>
              <Dots plans={plans} />
              <ul className="mt-1 hidden space-y-1 lg:block">
                {plans.slice(0, plans.length > VISIBLE ? VISIBLE - 1 : VISIBLE).map((plan) => (
                  <Chip key={plan.key} occurrence={plan} isStart={isSameDay(plan.start, day)} dragging={plan.key === drag?.key}
                    onPointerDown={(event) => startDrag(event, occurrences.find(({ key }) => key === plan.key)!, day)} />
                ))}
                {plans.length > VISIBLE && <li className="px-1.5 text-xs font-medium text-ink-soft">{plans.length - VISIBLE + 1} more</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Dots({ plans }: { plans: Occurrence[] }) {
  const lookOf = useEventLook();
  return (
    <span className="mt-0.5 flex h-2 justify-center gap-0.5 lg:hidden" aria-hidden>
      {plans.slice(0, 4).map(({ key, event }) => {
        const { color, shared } = lookOf(event);
        return <span key={key} className="size-1.5 rounded-full border" style={{ borderColor: color, background: shared ? color : "transparent" }} />;
      })}
    </span>
  );
}

type ChipProps = { occurrence: Occurrence; isStart: boolean; dragging: boolean; onPointerDown: (event: React.PointerEvent) => void };

function Chip({ occurrence, isStart, dragging, onPointerDown }: ChipProps) {
  const { open } = useEvents();
  const { color, shared, style } = useEventLook()(occurrence.event);
  const { event, title, start } = occurrence;
  return (
    <li>
      <button type="button" style={style} onPointerDown={onPointerDown}
        onClick={(click) => {
          click.stopPropagation();
          open(occurrence);
        }}
        className={`flex w-full touch-manipulation items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-left text-xs text-ink select-none hover:opacity-80 ${dragging ? "cursor-grabbing opacity-70" : "cursor-grab"}`}>
        <span className="size-1.5 shrink-0 rounded-full" style={{ background: color }} />
        {!event.isAllDay && isStart && <span className="hidden shrink-0 text-ink-soft tabular-nums 2xl:inline">{format(start, start.getMinutes() ? "h:mm" : "h a")}</span>}
        <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
        <PrivacyMark shared={shared} />
      </button>
    </li>
  );
}

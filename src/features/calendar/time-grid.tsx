"use client";

import { addMinutes, format, isSameDay, isToday, startOfDay } from "date-fns";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { clockTime, longDate } from "@/lib/dates";
import { useNow } from "@/lib/use-now";
import { layOutDay, MINUTES_IN_DAY, type PlacedOccurrence } from "./day-layout";
import { PrivacyMark, useEventLook } from "./event-look";
import { useEvents } from "./events-provider";
import { timeRange } from "./format";
import { occurrencesOn } from "./occurrences";
import type { Occurrence } from "./types";
import { useDrag } from "./use-drag";

const HOUR = 56;
const SNAP = 15;
const px = (minutes: number) => (minutes * HOUR) / 60;
const snap = (minutes: number) => Math.round(minutes / SNAP) * SNAP;

type Preview = { key: string; start: Date; end: Date };

/** One or more days side by side, by the hour. */
export function TimeGrid({ days, occurrences, onSelect }: { days: Date[]; occurrences: Occurrence[]; onSelect?: (day: Date) => void }) {
  const { open, create, move } = useEvents();
  const { surface, begin } = useDrag<HTMLDivElement>();
  const columns = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const now = useNow();

  // Opens a little before now, or in the morning on other days.
  const includesToday = days.some((day) => isToday(day));
  useEffect(() => {
    const hour = includesToday ? Math.max(0, new Date().getHours() - 3) : 7;
    surface.current?.scrollTo({ top: px(hour * 60) - 8 });
  }, [surface, includesToday]);

  const shown = occurrences.map((item) => (item.key === preview?.key ? { ...item, ...preview } : item));
  const allDay = days.map((day) => occurrencesOn(occurrences, day).filter(({ event }) => event.isAllDay));
  const template = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` };

  /** Day and minute under a point of the screen. */
  function locate(x: number, y: number) {
    const box = columns.current!.getBoundingClientRect();
    const column = Math.min(days.length - 1, Math.max(0, Math.floor(((x - box.left) / box.width) * days.length)));
    return { day: startOfDay(days[column]), minutes: ((y - box.top) / HOUR) * 60 };
  }

  function scrollNearEdges(y: number) {
    const box = surface.current!.getBoundingClientRect();
    if (y > box.bottom - 40) surface.current!.scrollBy(0, 14);
    else if (y < box.top + 40) surface.current!.scrollBy(0, -14);
  }

  function startDrag(event: ReactPointerEvent, occurrence: Occurrence, part: "whole" | "end") {
    event.stopPropagation();
    const { key, start, end } = occurrence;
    const length = (end.getTime() - start.getTime()) / 60_000;
    const grabbed = locate(event.clientX, event.clientY);
    // Distance from the start of the event to the finger, in minutes.
    const offset = (grabbed.day.getTime() - start.getTime()) / 60_000 + grabbed.minutes;
    let result = { start, end };
    begin(event, {
      onMove(x, y) {
        scrollNearEdges(y);
        const { day, minutes } = locate(x, y);
        if (part === "end") {
          const wanted = addMinutes(day, snap(minutes));
          const shortest = addMinutes(start, SNAP);
          result = { start, end: wanted > shortest ? wanted : shortest };
        } else {
          const from = addMinutes(day, snap(minutes - offset));
          result = { start: from, end: addMinutes(from, length) };
        }
        setPreview({ key, ...result });
      },
      onDrop() {
        void move(occurrence, result.start, result.end);
        setPreview(null);
      },
      onCancel: () => setPreview(null),
    });
  }

  function createAt(x: number, y: number) {
    const { day, minutes } = locate(x, y);
    create(addMinutes(day, Math.floor(minutes / 30) * 30));
  }

  return (
    <div ref={surface} className="relative min-h-0 flex-1 overflow-y-auto rounded-xl border border-line">
      <div className="sticky top-0 z-10 flex border-b border-line bg-sheet">
        <div className="w-14 shrink-0" />
        <div className="grid flex-1" style={template}>
          {days.map((day, index) => (
            <div key={day.getTime()} className="min-w-0 border-l border-line p-1.5">
              {days.length > 1 && (
                <button type="button" onClick={() => onSelect?.(day)} aria-label={`Open ${longDate(day)}`} className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1 text-sm hover:bg-well">
                  <span className="text-ink-soft">{format(day, "EEE")}</span>
                  <span className={`grid size-7 place-items-center rounded-full tabular-nums ${isToday(day) ? "bg-accent font-bold text-on-accent" : "font-semibold"}`}>{format(day, "d")}</span>
                </button>
              )}
              <div className="space-y-1">
                {allDay[index].map((item) => <AllDay key={item.key} occurrence={item} />)}
                {days.length === 1 && allDay[index].length === 0 && <p className="py-1 text-center text-sm text-ink-soft">No all-day plans</p>}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex" style={{ height: px(MINUTES_IN_DAY) }}>
        <div className="relative w-14 shrink-0" aria-hidden>
          {Array.from({ length: 23 }, (_, index) => (
            <span key={index} className="absolute right-2 -translate-y-1/2 text-xs text-ink-soft" style={{ top: px((index + 1) * 60) }}>
              {format(new Date(2000, 0, 1, index + 1), "h a")}
            </span>
          ))}
        </div>
        <div ref={columns} data-testid="hours" onClick={(event) => createAt(event.clientX, event.clientY)} className="relative grid flex-1 cursor-copy" style={template}>
          <div aria-hidden className="pointer-events-none absolute inset-0"
            style={{ backgroundImage: "linear-gradient(to bottom, var(--line) 1px, transparent 1px)", backgroundSize: `100% ${HOUR}px` }} />
          {days.map((day) => (
            <div key={day.getTime()} className="relative min-w-0 border-l border-line">
              {layOutDay(shown, day).map((placed) => (
                <Block key={placed.occurrence.key} placed={placed} dragging={placed.occurrence.key === preview?.key}
                  onOpen={() => open(occurrences.find(({ key }) => key === placed.occurrence.key)!)}
                  onDrag={(event, part) => startDrag(event, occurrences.find(({ key }) => key === placed.occurrence.key)!, part)} />
              ))}
              {now && isSameDay(now, day) && (
                <span aria-hidden className="pointer-events-none absolute inset-x-0 z-5 h-0.5 bg-accent before:absolute before:-top-1 before:-left-1 before:size-2.5 before:rounded-full before:bg-accent"
                  style={{ top: px(now.getHours() * 60 + now.getMinutes()) }} />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AllDay({ occurrence }: { occurrence: Occurrence }) {
  const { open } = useEvents();
  const { calendar, shared, style } = useEventLook()(occurrence.event);
  return (
    <button type="button" onClick={() => open(occurrence)} style={style} className="flex w-full items-center gap-1.5 rounded-md border px-2 py-1 text-left text-xs font-medium hover:opacity-80">
      <span className="min-w-0 flex-1 truncate"><span aria-hidden>{calendar?.emoji}</span> {occurrence.title}</span>
      <PrivacyMark shared={shared} />
    </button>
  );
}

type BlockProps = {
  placed: PlacedOccurrence;
  dragging: boolean;
  onOpen: () => void;
  onDrag: (event: ReactPointerEvent, part: "whole" | "end") => void;
};

function Block({ placed: { occurrence, top, height, column, columns, startsHere, endsHere }, dragging, onOpen, onDrag }: BlockProps) {
  const { color, shared, style } = useEventLook()(occurrence.event);
  const roomy = height >= 45;
  return (
    <div className={`absolute p-px ${dragging ? "z-20 opacity-80" : ""}`}
      style={{ top: px(top), height: px(height), left: `${(column / columns) * 100}%`, width: `${100 / columns}%` }}
      onClick={(event) => event.stopPropagation()}>
      <button type="button" onClick={onOpen} onPointerDown={(event) => onDrag(event, "whole")} style={{ ...style, borderLeft: `4px solid ${color}` }}
        aria-label={`${occurrence.title}, ${timeRange(occurrence)}, ${shared ? "shared" : "only you"}`}
        className={`flex size-full touch-manipulation items-start gap-1 overflow-hidden border px-1.5 py-1 text-left text-xs select-none ${startsHere ? "rounded-t-lg" : ""} ${endsHere ? "rounded-b-lg" : ""} ${dragging ? "cursor-grabbing" : "cursor-grab"}`}>
        <span className={`min-w-0 flex-1 ${roomy ? "" : "flex gap-1.5"}`}>
          <span className={`font-semibold ${roomy ? "line-clamp-2" : "truncate"}`}>{occurrence.title}</span>
          <span className="block shrink-0 text-ink-soft tabular-nums">{roomy ? timeRange(occurrence) : clockTime(occurrence.start)}</span>
          {height >= 75 && occurrence.location && <span className="block truncate text-ink-soft">{occurrence.location}</span>}
        </span>
        <PrivacyMark shared={shared} />
      </button>
      {endsHere && (
        <span data-testid="resize" onPointerDown={(event) => onDrag(event, "end")} aria-hidden
          className="absolute inset-x-2 bottom-0 flex h-2.5 cursor-ns-resize items-end justify-center pb-1 pointer-coarse:h-4">
          <span className="h-0.5 w-6 rounded-full bg-ink-soft/50" />
        </span>
      )}
    </div>
  );
}

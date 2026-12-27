import { addDays, startOfDay } from "date-fns";
import type { Occurrence } from "./types";

export const MINUTES_IN_DAY = 1440;
/** Shorter events are drawn this tall, so they can be read and touched. */
const SHORTEST = 30;

export type PlacedOccurrence = {
  occurrence: Occurrence;
  /** Minutes from midnight. */
  top: number;
  height: number;
  column: number;
  columns: number;
  startsHere: boolean;
  endsHere: boolean;
};

/** Minutes on the clock since midnight; past midnight counts as the limit. */
function minutesInto(day: Date, date: Date) {
  if (date <= day) return 0;
  if (date >= addDays(day, 1)) return MINUTES_IN_DAY;
  return date.getHours() * 60 + date.getMinutes();
}

/** Places the timed events of one day, side by side where they overlap. */
export function layOutDay(occurrences: Occurrence[], date: Date): PlacedOccurrence[] {
  const day = startOfDay(date);
  const placed = occurrences
    .filter(({ event, start, end }) => !event.isAllDay && start < addDays(day, 1) && (end > day || start >= day))
    .map((occurrence): PlacedOccurrence => {
      const top = Math.min(minutesInto(day, occurrence.start), MINUTES_IN_DAY - SHORTEST);
      return {
        occurrence,
        top,
        height: Math.max(SHORTEST, minutesInto(day, occurrence.end) - top),
        column: 0,
        columns: 1,
        startsHere: occurrence.start >= day,
        endsHere: occurrence.end <= addDays(day, 1),
      };
    })
    .sort((a, b) => a.top - b.top || b.height - a.height);

  // Events that overlap, directly or through others, share one set of columns.
  let group: PlacedOccurrence[] = [];
  let groupEnd = 0;
  const closeGroup = () => {
    const columns = Math.max(0, ...group.map(({ column }) => column)) + 1;
    for (const item of group) item.columns = columns;
  };
  for (const item of placed) {
    if (item.top >= groupEnd) {
      closeGroup();
      group = [];
      groupEnd = 0;
    }
    const taken = new Set(group.filter((other) => other.top + other.height > item.top).map(({ column }) => column));
    while (taken.has(item.column)) item.column += 1;
    group.push(item);
    groupEnd = Math.max(groupEnd, item.top + item.height);
  }
  closeGroup();
  return placed;
}

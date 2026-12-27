import { addDays, format, isSameDay, isSameMonth, isSameYear } from "date-fns";
import { clockTime } from "@/lib/dates";
import { lastDayOf } from "./occurrences";
import type { Occurrence } from "./types";

/** "7:30 PM – 9:00 PM", "All day", "Jan 5, 10:00 PM – Jan 6, 2:00 AM" */
export function timeRange(occurrence: Pick<Occurrence, "event" | "start" | "end">) {
  const { event, start, end } = occurrence;
  const last = lastDayOf(occurrence);
  if (event.isAllDay) return isSameDay(start, last) ? "All day" : `${format(start, "MMM d")} – ${format(last, "MMM d")}`;
  if (start.getTime() === end.getTime()) return clockTime(start);
  if (isSameDay(start, last)) return `${clockTime(start)} – ${clockTime(end)}`;
  return `${format(start, "MMM d")}, ${clockTime(start)} – ${format(end, "MMM d")}, ${clockTime(end)}`;
}

/** "Dec 27 – Jan 2, 2027" */
export function weekTitle(first: Date) {
  const last = addDays(first, 6);
  if (isSameMonth(first, last)) return `${format(first, "MMM d")} – ${format(last, "d, yyyy")}`;
  return `${format(first, isSameYear(first, last) ? "MMM d" : "MMM d, yyyy")} – ${format(last, "MMM d, yyyy")}`;
}

export const REMINDERS: { minutes: number; label: string }[] = [
  { minutes: 0, label: "When it starts" },
  { minutes: 10, label: "10 minutes before" },
  { minutes: 30, label: "30 minutes before" },
  { minutes: 60, label: "1 hour before" },
  { minutes: 180, label: "3 hours before" },
  { minutes: 1440, label: "1 day before" },
  { minutes: 10_080, label: "1 week before" },
];

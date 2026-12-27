import { TZDate } from "@date-fns/tz";
import { addMinutes, format, isSameDay, startOfDay } from "date-fns";
import { addDaysTo, daysBetween, recurrenceDays } from "./recurrence";
import type { EventException, EventRecord, Occurrence } from "./types";

export const dayKey = (date: Date) => format(date, "yyyy-MM-dd");

/** A plain day as local midnight. `new Date("2027-01-05")` would be UTC. */
export function fromDayKey(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}

/** Local dates to the stored form. All-day events are plain days in UTC. */
export function toStored(date: Date, isAllDay: boolean) {
  return isAllDay ? `${dayKey(date)}T00:00:00.000Z` : date.toISOString();
}

function fromStored(instant: string, isAllDay: boolean) {
  return isAllDay ? fromDayKey(instant.slice(0, 10)) : new Date(instant);
}

/** The first day of a series, in the time zone where it was planned. */
export function firstDay(event: EventRecord) {
  if (event.isAllDay) return new Date(event.startsAt).toISOString().slice(0, 10);
  return format(new TZDate(event.startsAt, event.timeZone), "yyyy-MM-dd");
}

/** Same hour on the clock of the event's time zone, on another day. */
function startOn(day: string, event: EventRecord) {
  if (event.isAllDay) return fromDayKey(day);
  const original = new TZDate(event.startsAt, event.timeZone);
  const [year, month, date] = day.split("-").map(Number);
  return new Date(new TZDate(year, month - 1, date, original.getHours(), original.getMinutes(), 0, event.timeZone).getTime());
}

function endFrom(start: Date, event: EventRecord) {
  if (event.isAllDay) return fromDayKey(addDaysTo(dayKey(start), daysBetween(event.startsAt.slice(0, 10), event.endsAt.slice(0, 10))));
  return addMinutes(start, (new Date(event.endsAt).getTime() - new Date(event.startsAt).getTime()) / 60_000);
}

function build(event: EventRecord, occurrenceOn: string | null, exception?: EventException): Occurrence {
  const start = exception?.startsAt
    ? fromStored(exception.startsAt, event.isAllDay)
    : occurrenceOn
      ? startOn(occurrenceOn, event)
      : fromStored(event.startsAt, event.isAllDay);
  return {
    key: occurrenceOn ? `${event.id}:${occurrenceOn}` : event.id,
    event,
    occurrenceOn,
    title: exception?.title ?? event.title,
    description: exception?.description ?? event.description,
    notes: exception?.notes ?? event.notes,
    location: exception?.location ?? event.location,
    start,
    end: exception?.endsAt ? fromStored(exception.endsAt, event.isAllDay) : endFrom(start, event),
  };
}

/** Everything that touches the time from `from` up to, not including, `to`. */
export function occurrencesBetween(events: EventRecord[], from: Date, to: Date): Occurrence[] {
  const touches = ({ start, end }: Occurrence) => start < to && (end > from || start >= from);

  return events
    .flatMap((event) => {
      if (!event.rule) return [build(event, null)];
      const first = firstDay(event);
      const length = Math.ceil((new Date(event.endsAt).getTime() - new Date(event.startsAt).getTime()) / 86_400_000);
      // A margin for time zones; `touches` does the exact cut.
      const days = new Set(recurrenceDays(event.rule, first, addDaysTo(dayKey(from), -length - 1), addDaysTo(dayKey(to), 1)));
      // A moved occurrence can land here from a day outside the range.
      for (const { occurrenceOn } of event.exceptions) {
        if (recurrenceDays(event.rule, first, occurrenceOn, occurrenceOn).length > 0) days.add(occurrenceOn);
      }
      return [...days].flatMap((day) => {
        const exception = event.exceptions.find(({ occurrenceOn }) => occurrenceOn === day);
        return exception?.isCancelled ? [] : [build(event, day, exception)];
      });
    })
    .filter(touches)
    .sort(byDay);
}

/** Day by day; within a day, all-day plans first and then by hour. */
function byDay(a: Occurrence, b: Occurrence) {
  return (
    dayKey(a.start).localeCompare(dayKey(b.start)) ||
    Number(b.event.isAllDay) - Number(a.event.isAllDay) ||
    a.start.getTime() - b.start.getTime() ||
    a.title.localeCompare(b.title)
  );
}

export const occurrencesOn = (occurrences: Occurrence[], day: Date) => {
  const start = startOfDay(day);
  const end = fromDayKey(addDaysTo(dayKey(day), 1));
  return occurrences.filter((item) => item.start < end && (item.end > start || isSameDay(item.start, start)));
};

/** Last day an occurrence is on, for an exclusive end. */
export const lastDayOf = ({ start, end }: Pick<Occurrence, "start" | "end">) => (end > start ? new Date(end.getTime() - 1) : start);

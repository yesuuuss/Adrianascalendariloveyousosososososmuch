import { TZDate } from "@date-fns/tz";
import { addDays, addMinutes, format, subMinutes } from "date-fns";
import { dayKey, occurrencesBetween } from "@/features/calendar/occurrences";
import type { EventException, EventRecord, Occurrence } from "@/features/calendar/types";

/** All-day plans have no hour, so their reminders count from this one. */
export const ALL_DAY_HOUR = 9;
/** A late run still sends what it missed, up to this many minutes ago. */
const GRACE = 60;

/** The moment to remind of an occurrence, for someone in a time zone. */
export function reminderTime({ event, start }: Pick<Occurrence, "event" | "start">, minutesBefore: number, timeZone: string) {
  if (!event.isAllDay) return subMinutes(start, minutesBefore);
  const base = new TZDate(start.getFullYear(), start.getMonth(), start.getDate(), ALL_DAY_HOUR, 0, 0, timeZone);
  return subMinutes(new Date(base.getTime()), minutesBefore);
}

export type DueSources = {
  events: (Pick<EventRecord, "id" | "startsAt" | "endsAt" | "isAllDay" | "timeZone" | "rule"> & {
    recipient: string;
    homeTimeZone: string;
    minutesBefore: number;
    exceptions: Pick<EventException, "occurrenceOn" | "isCancelled" | "startsAt" | "endsAt">[];
  })[];
  reminders: { id: string; remindAt: string; timeZone: string; rule: string | null; recipients: string[] }[];
};

export type NewNotification = {
  recipient: string;
  kind: "event_reminder" | "reminder";
  subject: string;
  /** The same moment of the same item is never announced twice. */
  dedupe: string;
  occurrence_on: string | null;
};

const iso = (value: string) => new Date(value).toISOString();

const blankEvent = {
  calendarId: "",
  createdBy: "",
  title: "",
  description: "",
  notes: "",
  location: "",
  visibility: "calendar" as const,
  userIds: [],
  guests: [],
  minutesBefore: null,
};

/** What has to be announced at `now`. The only part that needs to know rules. */
export function findDue({ events, reminders }: DueSources, now: Date): NewNotification[] {
  const isDue = (moment: Date) => moment <= now && moment > subMinutes(now, GRACE);

  const fromEvents = events.flatMap(({ recipient, homeTimeZone, minutesBefore, exceptions, ...stored }) => {
    const event: EventRecord = {
      ...blankEvent,
      ...stored,
      startsAt: iso(stored.startsAt),
      endsAt: iso(stored.endsAt),
      exceptions: exceptions.map((exception) => ({
        ...exception,
        startsAt: exception.startsAt && iso(exception.startsAt),
        endsAt: exception.endsAt && iso(exception.endsAt),
        title: null,
        description: null,
        notes: null,
        location: null,
      })),
    };
    // Two days of margin cover any time zone; `isDue` does the exact cut.
    const around = addMinutes(now, minutesBefore);
    return occurrencesBetween([event], addDays(around, -2), addDays(around, 2)).flatMap((occurrence): NewNotification[] => {
      const moment = reminderTime(occurrence, minutesBefore, homeTimeZone);
      if (!isDue(moment)) return [];
      const day = occurrence.occurrenceOn ?? (event.isAllDay ? dayKey(occurrence.start) : format(new TZDate(occurrence.start.getTime(), homeTimeZone), "yyyy-MM-dd"));
      return [{ recipient, kind: "event_reminder", subject: event.id, dedupe: `event:${event.id}:${moment.toISOString()}`, occurrence_on: day }];
    });
  });

  const fromReminders = reminders.flatMap(({ id, remindAt, timeZone, rule, recipients }) => {
    const moments = momentsOf({ remindAt, timeZone, rule }, subMinutes(now, GRACE), addMinutes(now, 1)).filter(isDue);
    return moments.flatMap((moment) =>
      recipients.map((recipient): NewNotification => ({ recipient, kind: "reminder", subject: id, dedupe: `reminder:${id}:${moment.toISOString()}`, occurrence_on: null })),
    );
  });

  return [...fromEvents, ...fromReminders];
}

/** Every time a reminder rings in a range. A reminder is an event with no length. */
export function momentsOf({ remindAt, timeZone, rule }: { remindAt: string; timeZone: string; rule: string | null }, from: Date, to: Date) {
  const event: EventRecord = { ...blankEvent, id: "", startsAt: iso(remindAt), endsAt: iso(remindAt), isAllDay: false, timeZone, rule, exceptions: [] };
  return occurrencesBetween([event], from, to).map(({ start }) => start);
}

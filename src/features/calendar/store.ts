import { browserSupabase } from "@/lib/supabase/browser";
import { saveEvent } from "./actions";
import type { EventException, EventInput, EventRecord } from "./types";

/** Where events live: the database, or memory in the preview. */
export type EventStore = {
  list: (from: Date, to: Date) => Promise<EventRecord[]>;
  save: (input: EventInput) => Promise<void>;
  setTimes: (id: string, startsAt: string, endsAt: string) => Promise<void>;
  setRule: (id: string, rule: string) => Promise<void>;
  saveException: (id: string, exception: EventException) => Promise<void>;
  remove: (id: string) => Promise<void>;
};

const COLUMNS = `id, calendar_id, created_by, title, description, notes, location, starts_at, ends_at, is_all_day,
  time_zone, recurrence_rule, visibility,
  event_exceptions(occurrence_on, is_cancelled, title, description, notes, location, starts_at, ends_at),
  event_participants(user_id, guest_name), event_reminders(minutes_before)`;
const PAGE = 1000;

type EventRow = {
  id: string;
  calendar_id: string;
  created_by: string;
  title: string;
  description: string;
  notes: string;
  location: string;
  starts_at: string;
  ends_at: string;
  is_all_day: boolean;
  time_zone: string;
  recurrence_rule: string | null;
  visibility: EventRecord["visibility"];
  event_exceptions: {
    occurrence_on: string;
    is_cancelled: boolean;
    title: string | null;
    description: string | null;
    notes: string | null;
    location: string | null;
    starts_at: string | null;
    ends_at: string | null;
  }[];
  event_participants: { user_id: string | null; guest_name: string | null }[];
  event_reminders: { minutes_before: number }[];
};

const iso = (value: string) => new Date(value).toISOString();
const isoOrNull = (value: string | null) => value && iso(value);

const fromRow = (row: EventRow): EventRecord => ({
  id: row.id,
  calendarId: row.calendar_id,
  createdBy: row.created_by,
  title: row.title,
  description: row.description,
  notes: row.notes,
  location: row.location,
  startsAt: iso(row.starts_at),
  endsAt: iso(row.ends_at),
  isAllDay: row.is_all_day,
  timeZone: row.time_zone,
  rule: row.recurrence_rule,
  visibility: row.visibility,
  userIds: row.event_participants.flatMap(({ user_id }) => user_id ?? []),
  guests: row.event_participants.flatMap(({ guest_name }) => guest_name ?? []),
  minutesBefore: row.event_reminders[0]?.minutes_before ?? null,
  exceptions: row.event_exceptions.map((exception) => ({
    occurrenceOn: exception.occurrence_on,
    isCancelled: exception.is_cancelled,
    title: exception.title,
    description: exception.description,
    notes: exception.notes,
    location: exception.location,
    startsAt: isoOrNull(exception.starts_at),
    endsAt: isoOrNull(exception.ends_at),
  })),
});

type Result = { data: unknown[] | null; error: { message: string } | null };

/** A write that row level security filters out changes nothing, silently. */
function requireOneRow({ data, error }: Result) {
  if (error) throw new Error(error.message);
  if (data?.length !== 1) throw new Error("event_not_found");
}

export const databaseStore: EventStore = {
  async list(from, to) {
    const rows: EventRow[] = [];
    for (;;) {
      const { data, error } = await browserSupabase()
        .from("events")
        .select(COLUMNS)
        .lt("starts_at", to.toISOString())
        .or(`recurrence_rule.not.is.null,ends_at.gte.${from.toISOString()}`)
        .order("starts_at")
        .order("id")
        .range(rows.length, rows.length + PAGE - 1)
        .overrideTypes<EventRow[], { merge: false }>();
      if (error) throw new Error(error.message);
      rows.push(...data);
      if (data.length < PAGE) return rows.map(fromRow);
    }
  },
  async save(input) {
    const { ok } = await saveEvent(input);
    if (!ok) throw new Error("The event was not saved");
  },
  async setTimes(id, startsAt, endsAt) {
    requireOneRow(await browserSupabase().from("events").update({ starts_at: startsAt, ends_at: endsAt }).eq("id", id).select("id"));
  },
  async setRule(id, rule) {
    requireOneRow(await browserSupabase().from("events").update({ recurrence_rule: rule }).eq("id", id).select("id"));
  },
  async saveException(id, exception) {
    const { error } = await browserSupabase().from("event_exceptions").upsert({
      event_id: id,
      occurrence_on: exception.occurrenceOn,
      is_cancelled: exception.isCancelled,
      title: exception.title,
      description: exception.description,
      notes: exception.notes,
      location: exception.location,
      starts_at: exception.startsAt,
      ends_at: exception.endsAt,
    });
    if (error) throw new Error(error.message);
  },
  async remove(id) {
    requireOneRow(await browserSupabase().from("events").delete().eq("id", id).select("id"));
  },
};

/** Behaves the same, and forgets everything on reload. */
export function createMemoryStore(initial: EventRecord[], me: string): EventStore {
  let events = initial;
  const change = (id: string, update: (event: EventRecord) => EventRecord) => {
    events = events.map((event) => (event.id === id ? update(event) : event));
  };
  return {
    list: async () => events,
    async save({ id, ...input }) {
      if (id) change(id, (event) => ({ ...event, ...input }));
      else events = [...events, { ...input, id: crypto.randomUUID(), createdBy: me, exceptions: [] }];
    },
    setTimes: async (id, startsAt, endsAt) => change(id, (event) => ({ ...event, startsAt, endsAt })),
    setRule: async (id, rule) => change(id, (event) => ({ ...event, rule })),
    saveException: async (id, exception) =>
      change(id, (event) => ({
        ...event,
        exceptions: [...event.exceptions.filter(({ occurrenceOn }) => occurrenceOn !== exception.occurrenceOn), exception],
      })),
    async remove(id) {
      events = events.filter((event) => event.id !== id);
    },
  };
}

export type Visibility = "calendar" | "private" | "shared";

/** A changed or cancelled day of a repeating event. Null means unchanged. */
export type EventException = {
  occurrenceOn: string;
  isCancelled: boolean;
  title: string | null;
  description: string | null;
  notes: string | null;
  location: string | null;
  startsAt: string | null;
  endsAt: string | null;
};

/** An event as it is stored. Instants are ISO strings. */
export type EventRecord = {
  id: string;
  calendarId: string;
  createdBy: string;
  title: string;
  description: string;
  notes: string;
  location: string;
  startsAt: string;
  endsAt: string;
  isAllDay: boolean;
  timeZone: string;
  rule: string | null;
  visibility: Visibility;
  userIds: string[];
  guests: string[];
  /** Mine. The partner has their own. */
  minutesBefore: number | null;
  exceptions: EventException[];
};

/** What the form sends. Without an id it creates a new event. */
export type EventInput = Omit<EventRecord, "id" | "createdBy" | "exceptions"> & { id?: string };

/** One appearance of an event on the calendar, in this device's local time. */
export type Occurrence = {
  key: string;
  event: EventRecord;
  /** The day that identifies it within a series. Null if it does not repeat. */
  occurrenceOn: string | null;
  title: string;
  description: string;
  notes: string;
  location: string;
  start: Date;
  /** Exclusive: an all-day event on the 5th ends at midnight on the 6th. */
  end: Date;
};

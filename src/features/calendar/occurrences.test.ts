import { describe, expect, it } from "vitest";
import { dayKey, lastDayOf, occurrencesBetween, occurrencesOn, toStored } from "./occurrences";
import type { EventException, EventRecord } from "./types";

const base: EventRecord = {
  id: "e",
  calendarId: "c",
  createdBy: "me",
  title: "Coffee date",
  description: "",
  notes: "",
  location: "",
  startsAt: new Date(2027, 0, 5, 19, 30).toISOString(),
  endsAt: new Date(2027, 0, 5, 21, 0).toISOString(),
  isAllDay: false,
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  rule: null,
  visibility: "calendar",
  userIds: [],
  guests: [],
  minutesBefore: null,
  exceptions: [],
};
const unchanged: EventException = { occurrenceOn: "", isCancelled: false, title: null, description: null, notes: null, location: null, startsAt: null, endsAt: null };
const january = [new Date(2027, 0, 1), new Date(2027, 1, 1)] as const;
const daysOf = (event: EventRecord) => occurrencesBetween([event], ...january).map(({ start }) => dayKey(start));

describe("occurrencesBetween", () => {
  it("includes events that only touch the range", () => {
    const overnight = { ...base, startsAt: new Date(2026, 11, 31, 22).toISOString(), endsAt: new Date(2027, 0, 1, 2).toISOString() };
    const before = { ...base, startsAt: new Date(2026, 11, 31, 22).toISOString(), endsAt: new Date(2027, 0, 1).toISOString() };
    expect(occurrencesBetween([overnight], ...january)).toHaveLength(1);
    expect(occurrencesBetween([before], ...january)).toHaveLength(0);
  });

  it("keeps the hour and length of every repetition", () => {
    const found = occurrencesBetween([{ ...base, rule: "FREQ=WEEKLY;INTERVAL=1" }], ...january);
    expect(found.map(({ start }) => dayKey(start))).toEqual(["2027-01-05", "2027-01-12", "2027-01-19", "2027-01-26"]);
    for (const { start, end } of found) expect([start.getHours(), start.getMinutes(), end.getHours()]).toEqual([19, 30, 21]);
  });

  it("follows the clock of the time zone where it was planned", () => {
    // 9:00 in Los Angeles, across the clock change of March 14, 2027.
    const event = { ...base, timeZone: "America/Los_Angeles", startsAt: "2027-03-08T17:00:00Z", endsAt: "2027-03-08T18:00:00Z", rule: "FREQ=WEEKLY;INTERVAL=1" };
    const found = occurrencesBetween([event], new Date("2027-03-01T00:00:00Z"), new Date("2027-03-20T00:00:00Z"));
    expect(found.map(({ start }) => start.toISOString())).toEqual(["2027-03-08T17:00:00.000Z", "2027-03-15T16:00:00.000Z"]);
  });

  it("drops cancelled days and applies changed ones, even from outside the range", () => {
    const event = {
      ...base,
      rule: "FREQ=WEEKLY;INTERVAL=1",
      exceptions: [
        { ...unchanged, occurrenceOn: "2027-01-12", isCancelled: true },
        { ...unchanged, occurrenceOn: "2027-01-19", title: "Movie night" },
        { ...unchanged, occurrenceOn: "2027-02-02", startsAt: new Date(2027, 0, 30, 10).toISOString(), endsAt: new Date(2027, 0, 30, 11).toISOString() },
        { ...unchanged, occurrenceOn: "2027-01-06", title: "Not a day of this series" },
      ],
    };
    const found = occurrencesBetween([event], ...january);
    expect(found.map(({ start, title }) => [dayKey(start), title])).toEqual([
      ["2027-01-05", "Coffee date"],
      ["2027-01-19", "Movie night"],
      ["2027-01-26", "Coffee date"],
      ["2027-01-30", "Coffee date"],
    ]);
  });
});

describe("all-day events", () => {
  const trip = { ...base, isAllDay: true, startsAt: toStored(new Date(2027, 0, 5), true), endsAt: toStored(new Date(2027, 0, 8), true) };

  it("stay on their days in any time zone", () => {
    expect(trip.startsAt).toBe("2027-01-05T00:00:00.000Z");
    const [found] = occurrencesBetween([trip], ...january);
    expect([dayKey(found.start), dayKey(lastDayOf(found))]).toEqual(["2027-01-05", "2027-01-07"]);
    const on = (date: number) => occurrencesOn([found], new Date(2027, 0, date)).length;
    expect([on(4), on(5), on(7), on(8)]).toEqual([0, 1, 1, 0]);
  });

  it("come first in their own day, not before earlier days", () => {
    const plan = (id: string, hour: number, date: number) => ({ ...base, id, startsAt: new Date(2027, 0, date, hour).toISOString(), endsAt: new Date(2027, 0, date, hour + 1).toISOString() });
    const found = occurrencesBetween([plan("late", 20, 5), { ...trip, id: "trip" }, plan("before", 9, 4), plan("early", 8, 5)], ...january);
    expect(found.map(({ key }) => key)).toEqual(["before", "trip", "early", "late"]);
  });

  it("repeat with the same number of days", () => {
    expect(daysOf({ ...trip, rule: "FREQ=WEEKLY;INTERVAL=2" })).toEqual(["2027-01-05", "2027-01-19"]);
    const second = occurrencesBetween([{ ...trip, rule: "FREQ=WEEKLY;INTERVAL=2" }], ...january)[1];
    expect(dayKey(lastDayOf(second))).toBe("2027-01-21");
  });
});

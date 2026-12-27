import { describe, expect, it } from "vitest";
import { findDue, type DueSources } from "./due";

const event = (extra: Partial<DueSources["events"][number]> = {}): DueSources["events"][number] => ({
  recipient: "ana",
  homeTimeZone: "America/Guatemala",
  minutesBefore: 60,
  id: "dinner",
  startsAt: "2027-01-06T01:30:00+00:00", // 7:30 PM on the 5th in Guatemala
  endsAt: "2027-01-06T03:00:00+00:00",
  isAllDay: false,
  timeZone: "America/Guatemala",
  rule: null,
  exceptions: [],
  ...extra,
});
const reminder = (extra: Partial<DueSources["reminders"][number]> = {}): DueSources["reminders"][number] => ({
  id: "pill",
  remindAt: "2027-01-05T14:00:00+00:00",
  timeZone: "America/Guatemala",
  rule: null,
  recipients: ["ana"],
  ...extra,
});
const eventsAt = (now: string, extra = {}) => findDue({ events: [event(extra)], reminders: [] }, new Date(now));
const remindersAt = (now: string, extra = {}) => findDue({ events: [], reminders: [reminder(extra)] }, new Date(now));

describe("events", () => {
  it("ring at their time, and a late run gives the same notification", () => {
    expect(eventsAt("2027-01-06T00:29:59Z")).toEqual([]);
    const [onTime] = eventsAt("2027-01-06T00:30:10Z");
    expect(onTime).toEqual({ recipient: "ana", kind: "event_reminder", subject: "dinner", dedupe: "event:dinner:2027-01-06T00:30:00.000Z", occurrence_on: "2027-01-05" });
    expect(eventsAt("2027-01-06T01:20:00Z")).toEqual([onTime]);
    expect(eventsAt("2027-01-06T01:31:00Z")).toEqual([]);
  });

  it("ring for every repetition, except cancelled ones, and follow moved ones", () => {
    const weekly = {
      rule: "FREQ=WEEKLY;INTERVAL=1",
      exceptions: [
        { occurrenceOn: "2027-01-12", isCancelled: true, startsAt: null, endsAt: null },
        { occurrenceOn: "2027-01-19", isCancelled: false, startsAt: "2027-01-20T18:00:00+00:00", endsAt: "2027-01-20T19:00:00+00:00" },
      ],
    };
    expect(eventsAt("2027-01-13T00:30:10Z", weekly)).toEqual([]);
    expect(eventsAt("2027-01-20T00:30:10Z", weekly)).toEqual([]);
    expect(eventsAt("2027-01-20T17:00:10Z", weekly)).toMatchObject([{ occurrence_on: "2027-01-19" }]);
    expect(eventsAt("2027-01-27T00:30:10Z", weekly)).toMatchObject([{ occurrence_on: "2027-01-26" }]);
  });

  it("without an hour ring at 9 in the morning, wherever the person is", () => {
    const birthday = { isAllDay: true, startsAt: "2027-01-07T00:00:00+00:00", endsAt: "2027-01-08T00:00:00+00:00", minutesBefore: 1440 };
    expect(eventsAt("2027-01-06T15:00:10Z", birthday)).toMatchObject([{ occurrence_on: "2027-01-07" }]); // 9:00 in Guatemala
    expect(eventsAt("2027-01-06T14:59:00Z", birthday)).toEqual([]);
    expect(eventsAt("2027-01-06T17:00:10Z", { ...birthday, homeTimeZone: "America/Los_Angeles" })).toHaveLength(1);
    expect(eventsAt("2027-01-06T00:00:10Z", { ...birthday, homeTimeZone: "Asia/Tokyo" })).toHaveLength(1);
  });
});

describe("reminders", () => {
  it("ring for everyone they belong to", () => {
    expect(remindersAt("2027-01-05T14:00:20Z", { recipients: ["ana", "leo"] }).map(({ recipient }) => recipient)).toEqual(["ana", "leo"]);
    expect(remindersAt("2027-01-05T13:59:00Z")).toEqual([]);
  });

  it("keep ringing on their next days even if the last one was ignored", () => {
    const daily = { rule: "FREQ=DAILY;INTERVAL=1" };
    expect(remindersAt("2027-01-09T14:00:20Z", daily)).toMatchObject([{ dedupe: "reminder:pill:2027-01-09T14:00:00.000Z" }]);
    expect(remindersAt("2027-01-09T16:00:00Z", daily)).toEqual([]);
  });
});

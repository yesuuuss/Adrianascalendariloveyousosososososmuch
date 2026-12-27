import { describe, expect, it } from "vitest";
import type { Occurrence } from "@/features/calendar/types";
import type { Task } from "@/features/tasks/tasks";
import { collectReminders, nextMoment, type Reminder } from "./reminders";

const reminder = (extra: Partial<Reminder> = {}): Reminder => ({
  id: "r", ownerId: "me", shared: false, title: "Vitamins", description: "", remindAt: "2027-01-05T14:00:00.000Z",
  timeZone: "America/Guatemala", rule: null, priority: "normal", notify: true, calendarId: null, ...extra,
});
const next = (rule: string | null, now: string) => nextMoment(reminder({ rule }), new Date(now))?.toISOString() ?? null;

describe("nextMoment", () => {
  it("skips the ones that were missed", () => {
    expect(next("FREQ=DAILY;INTERVAL=1", "2027-01-05T14:05:00Z")).toBe("2027-01-06T14:00:00.000Z");
    expect(next("FREQ=DAILY;INTERVAL=1", "2027-01-09T20:00:00Z")).toBe("2027-01-10T14:00:00.000Z");
  });

  it("does not skip any when it is done early", () => {
    expect(next("FREQ=WEEKLY;INTERVAL=1", "2027-01-04T00:00:00Z")).toBe("2027-01-12T14:00:00.000Z");
  });

  it("finds far ones and knows when there are no more", () => {
    expect(next("FREQ=YEARLY;INTERVAL=5", "2027-01-06T00:00:00Z")).toBe("2032-01-05T14:00:00.000Z");
    expect(next("FREQ=DAILY;INTERVAL=1;UNTIL=20270105", "2027-01-05T15:00:00Z")).toBeNull();
    expect(next(null, "2027-01-05T15:00:00Z")).toBeNull();
  });
});

describe("collectReminders", () => {
  it("puts every kind in one list by time, and drops what no longer matters", () => {
    const now = new Date("2027-01-05T15:00:00Z");
    const plan = (title: string, start: string, minutesBefore: number | null) =>
      ({ key: title, title, start: new Date(start), event: { minutesBefore, isAllDay: false } }) as unknown as Occurrence;
    const task = (title: string, remindAt: string | null, completedAt: string | null = null) => ({ id: title, title, remindAt, completedAt, shared: true }) as unknown as Task;
    const items = collectReminders({
      now,
      isEventShared: () => false,
      occurrences: [plan("dentist", "2027-01-05T18:00:00Z", 60), plan("already rang", "2027-01-05T15:30:00Z", 60), plan("no reminder", "2027-01-05T18:00:00Z", null)],
      tasks: [task("tickets", "2027-01-05T14:30:00Z"), task("done", "2027-01-05T16:00:00Z", "2027-01-05T10:00:00Z"), task("plain", null)],
      reminders: [reminder()],
    });
    expect(items.map(({ title, isWaiting, source }) => [title, isWaiting, source])).toEqual([
      ["Vitamins", true, "reminder"],
      ["tickets", true, "task"],
      ["dentist", false, "event"],
    ]);
  });
});

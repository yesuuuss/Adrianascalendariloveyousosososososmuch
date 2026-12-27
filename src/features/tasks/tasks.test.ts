import { describe, expect, it } from "vitest";
import { FILTERS, lateness, matches, sortTasks, stateOf, type Task } from "./tasks";

const TODAY = "2027-01-06"; // A Wednesday
const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id, ownerId: "me", shared: false, title: id, notes: "", priority: "normal", category: "", dueOn: null, assignedTo: null,
  eventId: null, planTitle: null, completedAt: null, completedBy: null, createdAt: "2027-01-01T00:00:00Z", remindAt: null, ...extra,
});

describe("to-dos", () => {
  it("know their state", () => {
    const states = [{ dueOn: "2027-01-05" }, { dueOn: TODAY }, { dueOn: "2027-01-07" }, {}, { dueOn: "2027-01-05", completedAt: "2027-01-06T00:00:00Z" }];
    expect(states.map((extra) => stateOf(task("x", extra), TODAY))).toEqual(["overdue", "today", "later", "someday", "done"]);
    expect([lateness("2027-01-05", TODAY), lateness("2026-12-31", TODAY)]).toEqual(["1 day late", "6 days late"]);
  });

  it("answer every filter", () => {
    const tasks = [
      task("late", { dueOn: "2027-01-02" }),
      task("today", { dueOn: TODAY, shared: true }),
      task("saturday", { dueOn: "2027-01-09", shared: true, assignedTo: "them" }),
      task("sunday", { dueOn: "2027-01-10", shared: true, assignedTo: "me" }),
      task("someday"),
      task("done", { dueOn: TODAY, completedAt: "2027-01-06T10:00:00Z", shared: true, assignedTo: "them" }),
    ];
    const found = Object.fromEntries(FILTERS.map((filter) => [filter, tasks.filter((item) => matches(item, filter, TODAY, "me")).map(({ id }) => id)]));
    expect(found).toEqual({
      all: ["late", "today", "saturday", "sunday", "someday", "done"],
      open: ["late", "today", "saturday", "sunday", "someday"],
      done: ["done"],
      today: ["late", "today"],
      week: ["late", "today", "saturday"],
      mine: ["late", "sunday", "someday"],
      theirs: ["saturday", "done"],
    });
  });

  it("go by day, then priority, then age", () => {
    const sorted = sortTasks([task("whenever", { priority: "high" }), task("low", { dueOn: TODAY, priority: "low" }), task("newer", { dueOn: TODAY, priority: "high", createdAt: "2027-01-03T00:00:00Z" }), task("older", { dueOn: TODAY, priority: "high" }), task("first", { dueOn: "2027-01-01" })]);
    expect(sorted.map(({ id }) => id)).toEqual(["first", "older", "newer", "low", "whenever"]);
  });
});

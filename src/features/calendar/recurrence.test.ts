import { describe, expect, it } from "vitest";
import { describeRule, formatRule, parseRule, recurrenceDays } from "./recurrence";

const days = (rule: string, first: string, from: string, to: string) => recurrenceDays(rule, first, from, to);

describe("recurrenceDays", () => {
  it("repeats daily from the first day, keeping the interval", () => {
    expect(days("FREQ=DAILY;INTERVAL=1", "2027-01-05", "2027-01-01", "2027-01-07")).toEqual(["2027-01-05", "2027-01-06", "2027-01-07"]);
    expect(days("FREQ=DAILY;INTERVAL=3", "2027-01-01", "2027-01-05", "2027-01-12")).toEqual(["2027-01-07", "2027-01-10"]);
    expect(days("FREQ=DAILY;INTERVAL=5", "2027-01-01", "2027-01-02", "2027-01-05")).toEqual([]);
  });

  it("repeats weekly on several weekdays, every other week", () => {
    // January 5, 2027 is a Tuesday.
    expect(days("FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH", "2027-01-05", "2027-01-01", "2027-01-31")).toEqual(["2027-01-05", "2027-01-07", "2027-01-19", "2027-01-21"]);
    expect(days("FREQ=WEEKLY;INTERVAL=1", "2027-01-05", "2027-03-01", "2027-03-10")).toEqual(["2027-03-02", "2027-03-09"]);
    expect(days("FREQ=WEEKLY;INTERVAL=1;BYDAY=SU,TU", "2027-01-05", "2027-01-01", "2027-01-10")).toEqual(["2027-01-05", "2027-01-10"]);
  });

  it("skips months and years without that day", () => {
    expect(days("FREQ=MONTHLY;INTERVAL=1", "2027-01-31", "2027-01-01", "2027-05-31")).toEqual(["2027-01-31", "2027-03-31", "2027-05-31"]);
    expect(days("FREQ=YEARLY;INTERVAL=1", "2024-02-29", "2025-01-01", "2032-12-31")).toEqual(["2028-02-29", "2032-02-29"]);
    expect(days("FREQ=YEARLY;INTERVAL=1", "2020-06-14", "2027-06-14", "2027-06-14")).toEqual(["2027-06-14"]);
  });

  it("stops on the last day, included", () => {
    expect(days("FREQ=DAILY;INTERVAL=1;UNTIL=20270106", "2027-01-05", "2027-01-01", "2027-02-01")).toEqual(["2027-01-05", "2027-01-06"]);
    expect(days("FREQ=DAILY;INTERVAL=1;UNTIL=20270104", "2027-01-05", "2027-01-01", "2027-02-01")).toEqual([]);
  });
});

describe("rules as text", () => {
  it("survive a round trip", () => {
    const rule = "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;UNTIL=20270601";
    expect(formatRule(parseRule(rule))).toBe(rule);
    expect(describeRule(rule)).toBe("Every 2 weeks on Mon, Thu, until Jun 1, 2027");
    expect(describeRule("FREQ=YEARLY;INTERVAL=1")).toBe("Every year");
  });
});

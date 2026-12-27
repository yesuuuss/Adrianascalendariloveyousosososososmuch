import { describe, expect, it } from "vitest";
import { layOutDay } from "./day-layout";
import type { Occurrence } from "./types";

const day = new Date(2027, 0, 5);
const item = (key: string, start: Date, end: Date) => ({ key, start, end, event: { isAllDay: false } }) as unknown as Occurrence;
const at = (hour: number, minute = 0, date = 5) => new Date(2027, 0, date, hour, minute);
const summary = (items: Occurrence[]) =>
  layOutDay(items, day).map(({ occurrence, top, height, column, columns }) => [occurrence.key, top, height, column, columns]);

describe("layOutDay", () => {
  it("shares the width only among events that overlap", () => {
    expect(summary([item("a", at(9), at(11)), item("b", at(10), at(12)), item("c", at(11), at(13)), item("d", at(15), at(16))])).toEqual([
      ["a", 540, 120, 0, 2],
      ["b", 600, 120, 1, 2],
      ["c", 660, 120, 0, 2],
      ["d", 900, 60, 0, 1],
    ]);
  });

  it("cuts events that cross midnight and knows which end is visible", () => {
    const [late] = layOutDay([item("late", at(22), at(2, 0, 6))], day);
    expect([late.top, late.height, late.startsHere, late.endsHere]).toEqual([1320, 120, true, false]);
    const [early] = layOutDay([item("early", at(22, 0, 4), at(1))], day);
    expect([early.top, early.height, early.startsHere, early.endsHere]).toEqual([0, 60, false, true]);
    expect(layOutDay([item("yesterday", at(22, 0, 4), at(0))], day)).toEqual([]);
  });

  it("keeps very short events big enough to touch", () => {
    expect(summary([item("a", at(9), at(9))])).toEqual([["a", 540, 30, 0, 1]]);
    expect(summary([item("a", at(23, 50), at(23, 55))])).toEqual([["a", 1410, 30, 0, 1]]);
  });
});

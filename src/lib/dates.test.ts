import { describe, expect, it } from "vitest";
import { clockTime, longDate, relativeDay } from "./dates";

const at = (hour: number, minute = 0) => new Date(2026, 11, 26, hour, minute);

describe("dates", () => {
  it("writes dates and times", () => {
    expect(longDate(at(8))).toBe("Saturday, December 26");
    expect(clockTime(at(0, 5))).toBe("12:05 AM");
    expect(clockTime(at(19, 30))).toBe("7:30 PM");
  });

  it("counts calendar days, not 24-hour blocks", () => {
    const now = at(23, 59);
    expect(relativeDay(new Date(2026, 11, 27, 0, 1), now)).toBe("Tomorrow");
    expect(relativeDay(new Date(2027, 0, 7), now)).toBe("In 12 days");
    expect(relativeDay(at(1), now)).toBe("Today");
    expect(relativeDay(new Date(2026, 11, 23), now)).toBe("3 days ago");
  });
});

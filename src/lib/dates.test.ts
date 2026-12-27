import { describe, expect, it } from "vitest";
import { clockTime, greetingFor, longDate, relativeDay } from "./dates";

const at = (hour: number, minute = 0) => new Date(2026, 11, 26, hour, minute);

describe("dates", () => {
  it.each([
    [4, "Buenas noches"],
    [5, "Buenos días"],
    [12, "Buenas tardes"],
    [19, "Buenas noches"],
  ])("greets at %i:00 with %s", (hour, text) => expect(greetingFor(at(hour))).toBe(text));

  it("writes dates and times in Spanish", () => {
    expect(longDate(at(8))).toBe("Sábado 26 de diciembre");
    expect(clockTime(at(0, 5))).toBe("12:05 a. m.");
    expect(clockTime(at(19, 30))).toBe("7:30 p. m.");
  });

  it("counts calendar days, not 24-hour blocks", () => {
    const now = at(23, 59);
    expect(relativeDay(new Date(2026, 11, 27, 0, 1), now)).toBe("Mañana");
    expect(relativeDay(new Date(2027, 0, 7), now)).toBe("En 12 días");
    expect(relativeDay(at(1), now)).toBe("Hoy");
    expect(relativeDay(new Date(2026, 11, 23), now)).toBe("Hace 3 días");
  });
});

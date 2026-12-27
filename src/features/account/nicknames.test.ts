import { describe, expect, it } from "vitest";
import { nicknameOfTheDay, parseNicknames } from "./nicknames";

describe("nicknames", () => {
  it("reads one per line and drops blanks and repeats", () => {
    expect(parseNicknames(" sol \n\nmi cielo\r\nsol\n")).toEqual(["sol", "mi cielo"]);
  });

  it("rotates daily and is stable during the day", () => {
    const names = ["a", "b"];
    const morning = nicknameOfTheDay(names, new Date(2026, 11, 26, 0, 1));
    expect(nicknameOfTheDay(names, new Date(2026, 11, 26, 23, 59))).toBe(morning);
    expect(nicknameOfTheDay(names, new Date(2026, 11, 27))).not.toBe(morning);
    expect(nicknameOfTheDay([], new Date())).toBeNull();
    expect(names).toContain(nicknameOfTheDay(names, new Date(2020, 5, 2)));
  });
});

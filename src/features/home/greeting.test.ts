import { expect, it } from "vitest";
import { greetingFor } from "./greeting";

const hellos = (hour: number, minute = 0) => new Set([1, 2, 3].map((day) => greetingFor(new Date(2027, 0, day, hour, minute)).hello));

it("fits the time of day and changes from one day to the next", () => {
  expect(hellos(5)).toEqual(new Set(["Good morning", "Buenos días", "Hey"]));
  expect(hellos(11, 59)).toEqual(hellos(5));
  expect(hellos(12)).toEqual(new Set(["Good afternoon", "Hey", "Hola"]));
  expect(hellos(18)).toEqual(new Set(["Good evening", "Buenas noches", "Hey"]));
  expect(hellos(4)).toEqual(hellos(18));
});

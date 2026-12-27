import { differenceInCalendarDays } from "date-fns";

type Greeting = { hello: string; emoji: string };

/** Mostly English, with the Spanish that comes out on its own. */
const GREETINGS: Record<"morning" | "afternoon" | "night", Greeting[]> = {
  morning: [
    { hello: "Good morning", emoji: "❤️" },
    { hello: "Buenos días", emoji: "☕" },
    { hello: "Hey", emoji: "👀" },
  ],
  afternoon: [
    { hello: "Good afternoon", emoji: "☀️" },
    { hello: "Hey", emoji: "👀" },
    { hello: "Hola", emoji: "❤️" },
  ],
  night: [
    { hello: "Good evening", emoji: "🌙" },
    { hello: "Buenas noches", emoji: "❤️" },
    { hello: "Hey", emoji: "👀" },
  ],
};

/** A different one each day, and the same one until the time of day changes. */
export function greetingFor(date: Date): Greeting {
  const hour = date.getHours();
  const options = GREETINGS[hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 18 ? "afternoon" : "night"];
  return options[Math.abs(differenceInCalendarDays(date, new Date(2026, 0, 1))) % options.length];
}

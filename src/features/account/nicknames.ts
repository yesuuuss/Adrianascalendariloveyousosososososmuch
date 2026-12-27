import { differenceInCalendarDays } from "date-fns";

export const MAX_NICKNAMES = 20;
export const MAX_NICKNAME_LENGTH = 40;

/** One nickname per line, without blanks or repeats. */
export function parseNicknames(text: string) {
  const names = text.split("\n").map((line) => line.trim()).filter(Boolean);
  return [...new Set(names)];
}

/** Changes every day and stays the same all day. Null when there are none. */
export function nicknameOfTheDay(nicknames: string[], date: Date) {
  if (nicknames.length === 0) return null;
  return nicknames[differenceInCalendarDays(date, new Date(2026, 0, 1)) % nicknames.length] ?? nicknames[0];
}

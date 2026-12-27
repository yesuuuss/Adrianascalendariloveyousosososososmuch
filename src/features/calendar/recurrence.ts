/**
 * Repetition rules: the part of the iCalendar RRULE format that the app
 * offers. Works on plain days ("2027-01-05"), so time zones and clock changes
 * cannot move an occurrence to another day.
 */
export const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export type Frequency = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

export type Recurrence = {
  frequency: Frequency;
  interval: number;
  /** Only for weekly rules. */
  weekdays: Weekday[];
  /** Last possible day, included. */
  until: string | null;
};

const DAY = 86_400_000;
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);

export const addDaysTo = (day: string, days: number) => toDay(toDate(day).getTime() + days * DAY);
export const daysBetween = (from: string, to: string) => Math.round((toDate(to).getTime() - toDate(from).getTime()) / DAY);
export const weekdayOf = (day: string) => WEEKDAYS[toDate(day).getUTCDay()];

export function formatRule({ frequency, interval, weekdays, until }: Recurrence) {
  const parts = [`FREQ=${frequency}`, `INTERVAL=${interval}`];
  if (frequency === "WEEKLY" && weekdays.length > 0) {
    parts.push(`BYDAY=${WEEKDAYS.filter((weekday) => weekdays.includes(weekday)).join(",")}`);
  }
  if (until) parts.push(`UNTIL=${until.replaceAll("-", "")}`);
  return parts.join(";");
}

export function parseRule(rule: string): Recurrence {
  const values = Object.fromEntries(rule.split(";").map((part) => part.split("=")));
  return {
    frequency: values.FREQ as Frequency,
    interval: Number(values.INTERVAL ?? 1),
    weekdays: values.BYDAY ? (values.BYDAY.split(",") as Weekday[]) : [],
    until: values.UNTIL ? values.UNTIL.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3") : null,
  };
}

/** Days of the series between `from` and `to`, both included. */
export function recurrenceDays(rule: string, first: string, from: string, to: string): string[] {
  const { frequency, interval, weekdays, until } = parseRule(rule);
  const start = from > first ? from : first;
  const last = until && until < to ? until : to;
  if (last < start) return [];
  const inRange = (day: string) => day >= start && day <= last;

  if (frequency === "DAILY") {
    const skipped = Math.ceil(daysBetween(first, start) / interval) * interval;
    const count = Math.floor((daysBetween(first, last) - skipped) / interval) + 1;
    return Array.from({ length: Math.max(0, count) }, (_, index) => addDaysTo(first, skipped + index * interval));
  }

  if (frequency === "WEEKLY") {
    const offsets = (weekdays.length > 0 ? weekdays : [weekdayOf(first)]).map((weekday) => WEEKDAYS.indexOf(weekday)).sort();
    const firstSunday = addDaysTo(first, -toDate(first).getUTCDay());
    const step = interval * 7;
    const days: string[] = [];
    let week = addDaysTo(firstSunday, Math.max(0, Math.floor(daysBetween(firstSunday, start) / step)) * step);
    for (; week <= last; week = addDaysTo(week, step)) {
      days.push(...offsets.map((offset) => addDaysTo(week, offset)).filter(inRange));
    }
    return days;
  }

  // Months without that day (the 31st, February 29) are skipped.
  const origin = toDate(first);
  const monthStep = frequency === "YEARLY" ? interval * 12 : interval;
  const monthsUntil = (day: string) =>
    (toDate(day).getUTCFullYear() - origin.getUTCFullYear()) * 12 + toDate(day).getUTCMonth() - origin.getUTCMonth();
  const days: string[] = [];
  for (let months = Math.floor(monthsUntil(start) / monthStep) * monthStep; months <= monthsUntil(last); months += monthStep) {
    const date = new Date(Date.UTC(origin.getUTCFullYear(), origin.getUTCMonth() + months, origin.getUTCDate()));
    const day = toDay(date.getTime());
    if (date.getUTCDate() === origin.getUTCDate() && inRange(day)) days.push(day);
  }
  return days;
}

const WEEKDAY_NAMES: Record<Weekday, string> = { SU: "Sun", MO: "Mon", TU: "Tue", WE: "Wed", TH: "Thu", FR: "Fri", SA: "Sat" };
const UNITS: Record<Frequency, string> = { DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" };

/** "Every 2 weeks on Mon, Thu, until Jun 1, 2027" */
export function describeRule(rule: string) {
  const { frequency, interval, weekdays, until } = parseRule(rule);
  const unit = UNITS[frequency];
  let text = interval === 1 ? `Every ${unit}` : `Every ${interval} ${unit}s`;
  if (weekdays.length > 0) text += ` on ${weekdays.map((weekday) => WEEKDAY_NAMES[weekday]).join(", ")}`;
  if (until) text += `, until ${toDate(until).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}`;
  return text;
}

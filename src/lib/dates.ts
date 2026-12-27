import { differenceInCalendarDays, format } from "date-fns";

/** "Saturday, December 26" */
export const longDate = (date: Date) => format(date, "EEEE, MMMM d");

/** "7:30 PM" */
export const clockTime = (date: Date) => format(date, "h:mm a");

/** "Today", "Tomorrow", "In 12 days", "3 days ago" */
export function relativeDay(date: Date, now: Date) {
  const days = differenceInCalendarDays(date, now);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  return days > 0 ? `In ${days} days` : `${-days} days ago`;
}

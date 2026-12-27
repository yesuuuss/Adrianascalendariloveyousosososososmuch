import type { PlannerCalendar } from "@/features/account/planner-data";
import type { EventRecord, Visibility } from "./types";

/**
 * Mirrors the database rule for display only. A calendar I cannot see belongs
 * to my partner, so an event I do see there was shared with me.
 */
export function isShared({ visibility }: Pick<EventRecord, "visibility">, calendar: PlannerCalendar | undefined) {
  return visibility === "calendar" ? (calendar?.shared ?? true) : visibility === "shared";
}

/** Stores a choice only when it differs from what the calendar already says. */
export function visibilityFor(shared: boolean, calendar: PlannerCalendar): Visibility {
  if (shared === calendar.shared) return "calendar";
  return shared ? "shared" : "private";
}

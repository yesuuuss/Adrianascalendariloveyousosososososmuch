import type { ThemePreference } from "@/features/theme/theme";

export type Person = { id: string; name: string };

export type PlannerCalendar = {
  id: string;
  preset: string | null;
  name: string;
  emoji: string;
  color: string;
  shared: boolean;
};

/** What every page of the planner knows about the signed-in person. */
export type PlannerData = {
  isPreview: boolean;
  email: string;
  me: Person;
  partner: Person | null;
  /** What my partner calls me: greets me on the home screen. */
  nicknamesForMe: string[];
  /** What I call my partner: edited in settings. */
  nicknamesForPartner: string[];
  theme: ThemePreference;
  calendars: PlannerCalendar[];
  hiddenCalendarIds: string[];
};

const PRESET_ORDER = ["us", "work", "university", "personal", "dates", "trips", "cycle"];

/** The app's own calendars in a fixed order, then the ones people add. */
export function sortCalendars(calendars: PlannerCalendar[]) {
  const rank = ({ preset }: PlannerCalendar) => (preset ? PRESET_ORDER.indexOf(preset) : PRESET_ORDER.length);
  return calendars.toSorted((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "es"));
}

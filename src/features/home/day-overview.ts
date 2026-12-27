export type StickyColor = "butter" | "blush" | "sky" | "lilac" | "mint" | "peach";

type Upcoming = { title: string; when: Date; shared: boolean };

/** Everything the home screen shows about today. */
export type DayOverview = {
  events: { id: string; calendarId: string; title: string; startsAt: Date; endsAt: Date; location: string }[];
  message: { body: string; author: string; sentAt: Date } | null;
  stickies: { id: string; body: string; color: StickyColor }[];
  task: Upcoming | null;
  reminder: Upcoming | null;
  importantDate: Upcoming | null;
};

/** Real accounts start here; phases 3 to 6 fill it from the database. */
export const EMPTY_DAY: DayOverview = {
  events: [],
  message: null,
  stickies: [],
  task: null,
  reminder: null,
  importantDate: null,
};

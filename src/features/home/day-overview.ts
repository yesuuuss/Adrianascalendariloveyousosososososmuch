export type StickyColor = "butter" | "blush" | "sky" | "lilac" | "mint" | "peach";

type Upcoming = { title: string; when: Date; shared: boolean };

/**
 * The parts of the home screen that later phases fill from the database:
 * messages and sticky notes (5), important dates (6).
 */
export type DayOverview = {
  message: { body: string; author: string; sentAt: Date } | null;
  stickies: { id: string; body: string; color: StickyColor }[];
  importantDate: Upcoming | null;
};

export const EMPTY_DAY: DayOverview = { message: null, stickies: [], importantDate: null };

import { addDays, set, subHours } from "date-fns";
import type { PlannerData } from "@/features/account/planner-data";
import { toStored } from "@/features/calendar/occurrences";
import type { EventRecord } from "@/features/calendar/types";
import type { DayOverview } from "@/features/home/day-overview";

/**
 * Invented content used to preview the design when no Supabase project is
 * configured. This repository is public: never put real names, dates or
 * messages here.
 */
const calendar = (preset: string, emoji: string, name: string, color: string, shared: boolean) => ({
  id: preset,
  ownerId: "ana",
  preset,
  emoji,
  name,
  color,
  shared,
  description: "",
});

export const demoPlannerData: PlannerData = {
  isPreview: true,
  email: "ana@example.com",
  me: { id: "ana", name: "Ana" },
  partner: { id: "leo", name: "Leo", hasLeft: false },
  coupleId: "demo",
  nicknamesForMe: [],
  nicknamesForPartner: [],
  theme: "system",
  calendars: [
    calendar("us", "❤️", "Us", "#d4537a", true),
    calendar("work", "💼", "Work", "#4a7bc8", false),
    calendar("university", "🎓", "University", "#8b63c4", false),
    calendar("trips", "✈️", "Travel", "#4ba9cc", true),
    calendar("dates", "🎂", "Important Dates", "#d9a521", true),
    calendar("cycle", "🩷", "Cycle", "#e78fb0", false),
  ],
  hiddenCalendarIds: [],
};

const clock = (now: Date) => (hours: number, minutes = 0, days = 0) =>
  set(addDays(now, days), { hours, minutes, seconds: 0, milliseconds: 0 });

export function demoEvents(now: Date): EventRecord[] {
  const at = clock(now);
  const event = (id: string, calendarId: string, title: string, start: Date, end: Date, more: Partial<EventRecord> = {}): EventRecord => ({
    id,
    calendarId,
    createdBy: "ana",
    title,
    description: "",
    notes: "",
    location: "",
    startsAt: toStored(start, more.isAllDay ?? false),
    endsAt: toStored(end, more.isAllDay ?? false),
    isAllDay: false,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    rule: null,
    visibility: "calendar",
    userIds: [],
    guests: [],
    minutesBefore: null,
    exceptions: [],
    ...more,
  });
  return [
    event("e1", "work", "Team meeting", at(9), at(10)),
    event("e2", "university", "Entrega de proyecto", at(14), at(15), { location: "Online" }),
    event("e3", "us", "Dinner juntos", at(19, 30), at(21, 30), { location: "That Italian place", userIds: ["ana", "leo"], notes: "Table by the window, porfa." }),
    event("e4", "us", "Pick up Leo's gift", at(17, 0, 1), at(18, 0, 1), { visibility: "private", minutesBefore: 60 }),
    event("e5", "us", "Movie night", at(20, 0, 3), at(22, 30, 3), { createdBy: "leo", rule: "FREQ=WEEKLY;INTERVAL=1" }),
    event("e6", "dates", "Leo's birthday", at(0, 0, 12), at(0, 0, 13), { isAllDay: true, rule: "FREQ=YEARLY;INTERVAL=1" }),
    event("e7", "trips", "Weekend by the lake", at(0, 0, 6), at(0, 0, 9), { isAllDay: true, location: "Atitlán" }),
  ];
}

export function demoDay(now: Date): DayOverview {
  const at = clock(now);
  return {
    message: { body: "Te amo muchísimo. Hope your day is as pretty as you.", author: "Leo", sentAt: subHours(now, 2) },
    stickies: [
      { id: "s1", body: "Te amo ❤️", color: "blush" },
      { id: "s2", body: "Don't forget our date 😘", color: "sky" },
      { id: "s3", body: "Buy leche", color: "butter" },
    ],
    task: { title: "Book the restaurant", when: at(12, 0, 1), shared: true },
    importantDate: { title: "Leo's birthday", when: at(0, 0, 12), shared: true },
  };
}

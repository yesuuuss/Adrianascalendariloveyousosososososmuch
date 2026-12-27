"use client";

import { addDays, startOfDay } from "date-fns";
import { useEventLook } from "@/features/calendar/event-look";
import { useOccurrences } from "@/features/calendar/events-provider";
import { useLists } from "@/features/tasks/lists-provider";
import { collectReminders } from "./reminders";

/** Reminders of plans, to-dos and their own, in one list by time. */
export function useReminders(now: Date, days = 60) {
  const today = startOfDay(now);
  const occurrences = useOccurrences(today, addDays(today, days));
  const { tasks, reminders } = useLists();
  const lookOf = useEventLook();
  return collectReminders({ occurrences, tasks, reminders, isEventShared: ({ event }) => lookOf(event).shared, now });
}

import { addDays, addMilliseconds } from "date-fns";
import type { Occurrence } from "@/features/calendar/types";
import { momentsOf, reminderTime } from "@/features/notifications/due";
import type { Priority, Task } from "@/features/tasks/tasks";

/** A reminder of its own, not tied to a plan or a to-do. */
export type Reminder = {
  id: string;
  ownerId: string;
  shared: boolean;
  title: string;
  description: string;
  /** The oldest one still pending; repeating ones move it when done. */
  remindAt: string;
  timeZone: string;
  rule: string | null;
  priority: Priority;
  notify: boolean;
  calendarId: string | null;
};

export type ReminderInput = Omit<Reminder, "id" | "ownerId"> & { id?: string };

/** The next time after this one and after now, or null when it was the last. */
export function nextMoment(reminder: Pick<Reminder, "remindAt" | "timeZone" | "rule">, now: Date) {
  if (!reminder.rule) return null;
  const current = new Date(reminder.remindAt);
  const from = addMilliseconds(current > now ? current : now, 1);
  // Most answers are near; the last range covers any rule the app offers.
  for (const days of [40, 800, 40_000]) {
    const next = momentsOf(reminder, from, addDays(from, days))[0];
    if (next) return next;
  }
  return null;
}

/** Any reminder, wherever it comes from, ready to show. */
export type ReminderItem = {
  key: string;
  title: string;
  when: Date;
  shared: boolean;
  /** Rang already and still waits for someone. */
  isWaiting: boolean;
} & ({ source: "event"; occurrence: Occurrence } | { source: "task"; task: Task } | { source: "reminder"; reminder: Reminder });

type Sources = { occurrences: Occurrence[]; tasks: Task[]; reminders: Reminder[]; isEventShared: (occurrence: Occurrence) => boolean; now: Date };

export function collectReminders({ occurrences, tasks, reminders, isEventShared, now }: Sources): ReminderItem[] {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const items: ReminderItem[] = [
    ...occurrences.flatMap((occurrence): ReminderItem[] => {
      if (occurrence.event.minutesBefore === null) return [];
      const when = reminderTime(occurrence, occurrence.event.minutesBefore, timeZone);
      // Once it rang, the plan itself is what matters.
      if (when <= now) return [];
      return [{ source: "event", key: `event:${occurrence.key}`, title: occurrence.title, when, shared: isEventShared(occurrence), isWaiting: false, occurrence }];
    }),
    ...tasks.flatMap((task): ReminderItem[] => {
      if (!task.remindAt || task.completedAt) return [];
      const when = new Date(task.remindAt);
      return [{ source: "task", key: `task:${task.id}`, title: task.title, when, shared: task.shared, isWaiting: when <= now, task }];
    }),
    ...reminders.map((reminder): ReminderItem => {
      const when = new Date(reminder.remindAt);
      return { source: "reminder", key: `reminder:${reminder.id}`, title: reminder.title, when, shared: reminder.shared, isWaiting: when <= now, reminder };
    }),
  ];
  return items.sort((a, b) => a.when.getTime() - b.when.getTime());
}

export const KINDS = [
  "event_reminder",
  "task_reminder",
  "reminder",
  "tasks_due",
  "task_assigned",
  "love_note",
  "sticky_note",
  "important_date",
  "test",
] as const;
export type NotificationKind = (typeof KINDS)[number];

export type NotificationFacts = {
  id: string;
  kind: NotificationKind;
  actorName: string | null;
  subjectId: string | null;
  /** Null when it is gone, not visible, or not wanted on the lock screen. */
  subjectTitle: string | null;
  occurrenceOn: string | null;
  amount: number | null;
};

/** What each person can turn off for their phone. The bell always shows all. */
export const MUTABLE_KINDS: { kinds: NotificationKind[]; label: string }[] = [
  { kinds: ["event_reminder", "task_reminder", "reminder"], label: "Reminders I set" },
  { kinds: ["tasks_due"], label: "What's due, every morning at 9" },
  { kinds: ["task_assigned"], label: "To-dos my person gives me" },
  { kinds: ["love_note"], label: "Notes para mí" },
  { kinds: ["sticky_note"], label: "New stickies" },
  { kinds: ["important_date"], label: "Important dates" },
];

export type NotificationPreferences = { muted?: NotificationKind[]; showTitles?: boolean };

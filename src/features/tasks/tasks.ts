import { addDaysTo, daysBetween } from "@/features/calendar/recurrence";

export type Priority = "low" | "normal" | "high";

export type Task = {
  id: string;
  ownerId: string;
  shared: boolean;
  title: string;
  notes: string;
  priority: Priority;
  category: string;
  /** A plain day, or null for "whenever". */
  dueOn: string | null;
  assignedTo: string | null;
  eventId: string | null;
  /** Null when there is no plan, or it is one I cannot see. */
  planTitle: string | null;
  completedAt: string | null;
  completedBy: string | null;
  createdAt: string;
  /** Mine. The partner has their own. */
  remindAt: string | null;
};

export type TaskInput = Pick<Task, "title" | "notes" | "priority" | "category" | "dueOn" | "assignedTo" | "eventId" | "shared" | "remindAt"> & { id?: string };

export type TaskState = "overdue" | "today" | "later" | "someday" | "done";

/** `today` is a plain day on the clock of whoever is looking. */
export function stateOf({ completedAt, dueOn }: Pick<Task, "completedAt" | "dueOn">, today: string): TaskState {
  if (completedAt) return "done";
  if (!dueOn) return "someday";
  return dueOn < today ? "overdue" : dueOn === today ? "today" : "later";
}

export const FILTERS = ["all", "open", "done", "today", "week", "mine", "theirs"] as const;
export type TaskFilter = (typeof FILTERS)[number];

/** "Today" and "This week" keep what is late: it still needs doing. */
export function matches(task: Task, filter: TaskFilter, today: string, me: string) {
  const isOpen = !task.completedAt;
  switch (filter) {
    case "all":
      return true;
    case "open":
      return isOpen;
    case "done":
      return !isOpen;
    case "today":
      return isOpen && task.dueOn !== null && task.dueOn <= today;
    case "week": {
      const saturday = addDaysTo(today, 6 - new Date(`${today}T00:00:00Z`).getUTCDay());
      return isOpen && task.dueOn !== null && task.dueOn <= saturday;
    }
    case "mine":
      return task.assignedTo === me || (!task.shared && task.assignedTo === null);
    case "theirs":
      return task.assignedTo !== null && task.assignedTo !== me;
  }
}

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, normal: 1, low: 2 };

/** By day, then priority, then age. Done ones, the latest first. */
export function sortTasks(tasks: Task[]) {
  return tasks.toSorted((a, b) => {
    if (a.completedAt && b.completedAt) return b.completedAt.localeCompare(a.completedAt);
    return (
      (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999") ||
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
      a.createdAt.localeCompare(b.createdAt)
    );
  });
}

/** "2 days late" */
export function lateness(dueOn: string, today: string) {
  const days = daysBetween(dueOn, today);
  return days === 1 ? "1 day late" : `${days} days late`;
}

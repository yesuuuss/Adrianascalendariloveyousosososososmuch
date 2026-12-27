import type { Reminder, ReminderInput } from "@/features/reminders/reminders";
import { browserSupabase } from "@/lib/supabase/browser";
import { saveTask } from "./actions";
import type { Task, TaskInput } from "./tasks";

/** Where to-dos and reminders live: the database, or memory in the preview. */
export type ListStore = {
  load: () => Promise<{ tasks: Task[]; reminders: Reminder[] }>;
  saveTask: (input: TaskInput) => Promise<void>;
  setDone: (id: string, isDone: boolean) => Promise<void>;
  removeTask: (id: string) => Promise<void>;
  saveReminder: (input: ReminderInput) => Promise<void>;
  /** Null finishes it for good. */
  setNext: (id: string, remindAt: string | null) => Promise<void>;
  removeReminder: (id: string) => Promise<void>;
};

const TASK_COLUMNS = `id, owner_id, couple_id, title, notes, priority, category, due_on, assigned_to, event_id,
  completed_at, completed_by, created_at, task_reminders(remind_at), events(title)`;
const REMINDER_COLUMNS = "id, owner_id, couple_id, title, description, remind_at, time_zone, recurrence_rule, priority, notify, calendar_id";
const RECENTLY_DONE = 200;

type TaskRow = {
  id: string;
  owner_id: string;
  couple_id: string | null;
  title: string;
  notes: string;
  priority: Task["priority"];
  category: string;
  due_on: string | null;
  assigned_to: string | null;
  event_id: string | null;
  completed_at: string | null;
  completed_by: string | null;
  created_at: string;
  task_reminders: { remind_at: string }[];
  events: { title: string } | null;
};
type ReminderRow = {
  id: string;
  owner_id: string;
  couple_id: string | null;
  title: string;
  description: string;
  remind_at: string;
  time_zone: string;
  recurrence_rule: string | null;
  priority: Reminder["priority"];
  notify: boolean;
  calendar_id: string | null;
};

const iso = (value: string) => new Date(value).toISOString();

const toTask = (row: TaskRow): Task => ({
  id: row.id,
  ownerId: row.owner_id,
  shared: row.couple_id !== null,
  title: row.title,
  notes: row.notes,
  priority: row.priority,
  category: row.category,
  dueOn: row.due_on,
  assignedTo: row.assigned_to,
  eventId: row.event_id,
  planTitle: row.events?.title ?? null,
  completedAt: row.completed_at && iso(row.completed_at),
  completedBy: row.completed_by,
  createdAt: iso(row.created_at),
  remindAt: row.task_reminders[0] ? iso(row.task_reminders[0].remind_at) : null,
});
const toReminder = (row: ReminderRow): Reminder => ({
  id: row.id,
  ownerId: row.owner_id,
  shared: row.couple_id !== null,
  title: row.title,
  description: row.description,
  remindAt: iso(row.remind_at),
  timeZone: row.time_zone,
  rule: row.recurrence_rule,
  priority: row.priority,
  notify: row.notify,
  calendarId: row.calendar_id,
});

type Result = { data: unknown[] | null; error: { message: string } | null };

/** A write that row level security filters out changes nothing, silently. */
function requireOneRow({ data, error }: Result) {
  if (error) throw new Error(error.message);
  if (data?.length !== 1) throw new Error("Nothing was changed");
}

export function createDatabaseStore(me: string, coupleId: string | null): ListStore {
  const table = (name: "tasks" | "reminders") => browserSupabase().from(name);
  return {
    async load() {
      const [open, done, reminders] = await Promise.all([
        table("tasks").select(TASK_COLUMNS).is("completed_at", null).overrideTypes<TaskRow[], { merge: false }>(),
        table("tasks").select(TASK_COLUMNS).not("completed_at", "is", null).order("completed_at", { ascending: false }).limit(RECENTLY_DONE).overrideTypes<TaskRow[], { merge: false }>(),
        table("reminders").select(REMINDER_COLUMNS).is("completed_at", null).overrideTypes<ReminderRow[], { merge: false }>(),
      ]);
      const error = open.error ?? done.error ?? reminders.error;
      if (error) throw new Error(error.message);
      return { tasks: [...open.data!, ...done.data!].map(toTask), reminders: reminders.data!.map(toReminder) };
    },
    async saveTask(input) {
      const { ok } = await saveTask(input);
      if (!ok) throw new Error("The to-do was not saved");
    },
    async setDone(id, isDone) {
      // The database replaces this with its own clock and records who did it.
      requireOneRow(await table("tasks").update({ completed_at: isDone ? new Date().toISOString() : null }).eq("id", id).select("id"));
    },
    async removeTask(id) {
      requireOneRow(await table("tasks").delete().eq("id", id).select("id"));
    },
    async saveReminder({ id, ...input }) {
      const values = {
        title: input.title,
        description: input.description,
        remind_at: input.remindAt,
        time_zone: input.timeZone,
        recurrence_rule: input.rule,
        priority: input.priority,
        notify: input.notify,
        calendar_id: input.calendarId,
        couple_id: input.shared ? coupleId : null,
      };
      requireOneRow(await (id ? table("reminders").update(values).eq("id", id).select("id") : table("reminders").insert({ ...values, owner_id: me }).select("id")));
    },
    async setNext(id, remindAt) {
      const change = remindAt ? { remind_at: remindAt, completed_at: null } : { completed_at: new Date().toISOString() };
      requireOneRow(await table("reminders").update(change).eq("id", id).select("id"));
    },
    async removeReminder(id) {
      requireOneRow(await table("reminders").delete().eq("id", id).select("id"));
    },
  };
}

/** Behaves the same, and forgets everything on reload. */
export function createMemoryStore(initial: { tasks: Task[]; reminders: Reminder[] }, me: string): ListStore {
  let { tasks } = initial;
  let reminders: (Reminder & { isDone?: boolean })[] = initial.reminders;
  const created = () => ({ id: crypto.randomUUID(), ownerId: me });
  return {
    load: async () => ({ tasks, reminders: reminders.filter(({ isDone }) => !isDone) }),
    async saveTask({ id, ...input }) {
      tasks = id
        ? tasks.map((task) => (task.id === id ? { ...task, ...input } : task))
        : [...tasks, { ...input, ...created(), planTitle: null, completedAt: null, completedBy: null, createdAt: new Date().toISOString() }];
    },
    async setDone(id, isDone) {
      tasks = tasks.map((task) => (task.id === id ? { ...task, completedAt: isDone ? new Date().toISOString() : null, completedBy: isDone ? me : null } : task));
    },
    async removeTask(id) {
      tasks = tasks.filter((task) => task.id !== id);
    },
    async saveReminder({ id, ...input }) {
      reminders = id ? reminders.map((item) => (item.id === id ? { ...item, ...input } : item)) : [...reminders, { ...input, ...created() }];
    },
    async setNext(id, remindAt) {
      reminders = reminders.map((item) => (item.id === id ? { ...item, isDone: !remindAt, remindAt: remindAt ?? item.remindAt } : item));
    },
    async removeReminder(id) {
      reminders = reminders.filter((item) => item.id !== id);
    },
  };
}

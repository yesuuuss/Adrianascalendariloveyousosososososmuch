"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Toast, useNotice } from "@/components/ui/toast";
import { demoLists } from "@/demo/demo-data";
import { ReminderForm } from "@/features/reminders/reminder-form";
import { nextMoment, type Reminder, type ReminderInput } from "@/features/reminders/reminders";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import { createDatabaseStore, createMemoryStore } from "./store";
import { TaskForm } from "./task-form";
import type { Task, TaskInput } from "./tasks";

type Lists = {
  tasks: Task[];
  reminders: Reminder[];
  status: "loading" | "ready" | "failed";
  retry: () => void;
  /** Opens the form: with a to-do to edit it, with values to start a new one. */
  openTask: (task: Task | Partial<TaskInput>) => void;
  openReminder: (reminder?: Reminder) => void;
  addTask: (input: TaskInput) => Promise<boolean>;
  toggleTask: (task: Task) => Promise<void>;
  finishReminder: (reminder: Reminder) => Promise<void>;
};

type Forms = {
  task: Task | Partial<TaskInput> | null;
  reminder: { value?: Reminder } | null;
  close: () => void;
  saveTask: (input: TaskInput) => Promise<void>;
  removeTask: (id: string) => Promise<void>;
  saveReminder: (input: ReminderInput) => Promise<void>;
  removeReminder: (id: string) => Promise<void>;
};

const ListsContext = createContext<Lists | null>(null);
const FormsContext = createContext<Forms | null>(null);

export function useLists() {
  const value = useContext(ListsContext);
  if (!value) throw new Error("useLists needs ListsProvider");
  return value;
}

/** To-dos and reminders for the whole app. */
export function ListsProvider({ children }: { children: ReactNode }) {
  const { isPreview, me, coupleId } = usePlanner();
  const store = useMemo(
    () => (isPreview ? createMemoryStore(demoLists(new Date()), me.id) : createDatabaseStore(me.id, coupleId)),
    [isPreview, me.id, coupleId],
  );
  const [tasks, setTasks] = useState<Task[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [status, setStatus] = useState<Lists["status"]>("loading");
  const [task, setTask] = useState<Task | Partial<TaskInput> | null>(null);
  const [reminder, setReminder] = useState<{ value?: Reminder } | null>(null);
  const { notice, show, clear } = useNotice();
  // Only the newest answer counts, and none that started before a change.
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    try {
      const found = await store.load();
      if (request !== latest.current) return;
      setTasks(found.tasks);
      setReminders(found.reminders);
      setStatus("ready");
    } catch {
      if (request === latest.current) setStatus((current) => (current === "ready" ? current : "failed"));
    }
  }, [store]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the state is set after the request, not during the effect
    void load();
  }, [load]);
  useLiveRefresh(!isPreview, load);

  const commit = async (write: () => Promise<void>) => {
    latest.current++;
    try {
      await write();
    } finally {
      await load();
    }
  };

  async function toggleTask(item: Task) {
    const isDone = !item.completedAt;
    // Shown at once; the reload corrects it if the change did not go through.
    setTasks((all) => all.map((other) => (other.id === item.id ? { ...other, completedAt: isDone ? new Date().toISOString() : null, completedBy: isDone ? me.id : null } : other)));
    try {
      await commit(() => store.setDone(item.id, isDone));
      show({
        text: isDone ? "Done. Uno menos." : "Back on the list.",
        undo: () => void commit(() => store.setDone(item.id, !isDone)).catch(() => show({ text: "Couldn't undo that. Try again?" })),
      });
    } catch {
      show({ text: "Couldn't save that, so nothing changed." });
    }
  }

  async function finishReminder(item: Reminder) {
    const next = nextMoment(item, new Date());
    try {
      await commit(() => store.setNext(item.id, next?.toISOString() ?? null));
      show({
        text: next ? `Done. Next one on ${next.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}.` : "Done. Uno menos.",
        undo: () => void commit(() => store.setNext(item.id, item.remindAt)).catch(() => show({ text: "Couldn't undo that. Try again?" })),
      });
    } catch {
      show({ text: "Couldn't save that, so nothing changed." });
    }
  }

  const value: Lists = {
    tasks,
    reminders,
    status,
    retry: () => {
      setStatus("loading");
      void load();
    },
    openTask: setTask,
    openReminder: (item) => setReminder({ value: item }),
    async addTask(input) {
      try {
        await commit(() => store.saveTask(input));
        return true;
      } catch {
        show({ text: "Couldn't save it. Check your connection and try again." });
        return false;
      }
    },
    toggleTask,
    finishReminder,
  };

  const forms: Forms = {
    task,
    reminder,
    close: () => {
      setTask(null);
      setReminder(null);
    },
    async saveTask(input) {
      await commit(() => store.saveTask(input));
      setTask(null);
      show({ text: input.id ? "Changes saved." : "Listo, it's on the list." });
    },
    async removeTask(id) {
      await commit(() => store.removeTask(id));
      setTask(null);
      show({ text: "Deleted." });
    },
    async saveReminder(input) {
      await commit(() => store.saveReminder(input));
      setReminder(null);
      show({ text: input.id ? "Changes saved." : "Listo, I won't let you forget." });
    },
    async removeReminder(id) {
      await commit(() => store.removeReminder(id));
      setReminder(null);
      show({ text: "Deleted." });
    },
  };

  return (
    <ListsContext value={value}>
      <FormsContext value={forms}>{children}</FormsContext>
      <Toast notice={notice} onClose={clear} />
    </ListsContext>
  );
}

/**
 * The forms of ListsProvider. Apart, because they need the calendar and the
 * calendar needs the lists: this goes inside both.
 */
export function ListDialogs() {
  const forms = useContext(FormsContext);
  if (!forms) throw new Error("ListDialogs needs ListsProvider");
  return (
    <>
      {forms.task && <TaskForm task={forms.task} onClose={forms.close} onSave={forms.saveTask} onDelete={forms.removeTask} />}
      {forms.reminder && <ReminderForm reminder={forms.reminder.value} onClose={forms.close} onSave={forms.saveReminder} onDelete={forms.removeReminder} />}
    </>
  );
}

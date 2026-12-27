"use client";

import { Bell, CalendarDays, Check, CircleAlert, Flag } from "lucide-react";
import { usePlanner } from "@/components/shell/planner-provider";
import { PrivacyMark } from "@/features/calendar/event-look";
import { fromDayKey } from "@/features/calendar/occurrences";
import { clockTime, relativeDay } from "@/lib/dates";
import { useLists } from "./lists-provider";
import { lateness, stateOf, type Task } from "./tasks";

/** The round box to tick. Used by to-dos and reminders. */
export function Tick({ done, label, onClick }: { done: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={done} aria-label={label} onClick={onClick} className="group -m-2.5 grid size-11 shrink-0 place-items-center">
      <span className={`grid size-6 place-items-center rounded-full border-2 transition-colors ${done ? "border-accent bg-accent text-on-accent" : "border-ink-soft/50 group-hover:border-accent"}`}>
        <Check size={14} strokeWidth={3} aria-hidden className={`transition-transform duration-200 ${done ? "scale-100" : "scale-0"}`} />
      </span>
    </button>
  );
}

/** `inLists`: under a heading that already says when and who can see it. */
export function TaskRow({ task, today, inLists = false }: { task: Task; today: string; inLists?: boolean }) {
  const { me, partner } = usePlanner();
  const { toggleTask, openTask } = useLists();
  const state = stateOf(task, today);
  const nameOf = (id: string) => (id === me.id ? "me" : (partner?.name ?? "someone"));
  const now = fromDayKey(today);

  return (
    <li className="flex items-start gap-3 py-3">
      <Tick done={state === "done"} label={`Done: ${task.title}`} onClick={() => toggleTask(task)} />
      <button type="button" onClick={() => openTask(task)} className="min-w-0 flex-1 text-left">
        <span className={`block break-words ${state === "done" ? "text-ink-soft line-through" : "font-medium"}`}>{task.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-ink-soft">
          {state === "overdue" && (
            <span className="flex items-center gap-1 font-semibold text-accent"><CircleAlert size={14} aria-hidden /> {lateness(task.dueOn!, today)}</span>
          )}
          {((state === "today" && !inLists) || state === "later") && <span className={state === "today" ? "font-semibold text-ink" : ""}>{relativeDay(fromDayKey(task.dueOn!), now)}</span>}
          {state === "done" && task.shared && task.completedBy && <span>Done by {nameOf(task.completedBy)}</span>}
          {state !== "done" && task.priority === "high" && <span className="flex items-center gap-1"><Flag size={13} aria-hidden /> Important</span>}
          {state !== "done" && task.assignedTo && <span>For {nameOf(task.assignedTo)}</span>}
          {task.planTitle && <span className="flex min-w-0 items-center gap-1"><CalendarDays size={13} aria-hidden className="shrink-0" /> <span className="truncate">{task.planTitle}</span></span>}
          {state !== "done" && task.remindAt && (
            <span className="flex items-center gap-1"><Bell size={13} aria-hidden /> {relativeDay(new Date(task.remindAt), now)}, {clockTime(new Date(task.remindAt))}</span>
          )}
          {task.category && <span>{task.category}</span>}
        </span>
      </button>
      {!inLists && <span className="pt-1"><PrivacyMark shared={task.shared} /></span>}
    </li>
  );
}

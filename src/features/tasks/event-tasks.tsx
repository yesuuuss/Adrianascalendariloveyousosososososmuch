"use client";

import { Plus } from "lucide-react";
import { dayKey } from "@/features/calendar/occurrences";
import { useLists } from "./lists-provider";
import { TaskRow } from "./task-row";
import { sortTasks } from "./tasks";

/** What has to happen before a plan. Shown inside the plan. */
export function EventTasks({ eventId, shared, onLeave }: { eventId: string; shared: boolean; onLeave: () => void }) {
  const { tasks, openTask } = useLists();
  const linked = sortTasks(tasks.filter((task) => task.eventId === eventId));
  return (
    <section aria-label="To-dos for this plan" className="mt-5 border-t border-line pt-4">
      <h3 className="font-semibold">Before this happens</h3>
      {linked.length > 0 && <ul className="divide-y divide-line">{linked.map((task) => <TaskRow key={task.id} task={task} today={dayKey(new Date())} />)}</ul>}
      <button type="button" className="flex min-h-11 items-center gap-2 font-medium text-accent"
        onClick={() => {
          onLeave();
          openTask({ eventId, shared });
        }}>
        <Plus size={18} aria-hidden /> Add a to-do
      </button>
    </section>
  );
}

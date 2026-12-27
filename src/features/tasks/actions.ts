"use server";

import { serverSupabase } from "@/lib/supabase/server";
import type { TaskInput } from "./tasks";

/** Runs as the signed-in person, so the database checks every permission. */
export async function saveTask(input: TaskInput): Promise<{ ok: boolean }> {
  const supabase = await serverSupabase();
  const { error } = await supabase.rpc("save_task", {
    p_task: {
      id: input.id ?? null,
      title: input.title,
      notes: input.notes,
      priority: input.priority,
      category: input.category,
      due_on: input.dueOn,
      assigned_to: input.assignedTo,
      event_id: input.eventId,
    },
    p_shared: input.shared,
    p_remind_at: input.remindAt,
  });
  return { ok: !error };
}

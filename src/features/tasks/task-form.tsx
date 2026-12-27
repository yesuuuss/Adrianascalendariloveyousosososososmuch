"use client";

import { addDays, startOfDay } from "date-fns";
import { useState, type FormEvent } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Dialog } from "@/components/ui/dialog";
import { Button, Choice, Field, FormMessage, Select, TextArea } from "@/components/ui/form";
import { at, timeKey } from "@/features/calendar/event-form";
import { useOccurrences } from "@/features/calendar/events-provider";
import { dayKey } from "@/features/calendar/occurrences";
import { addDaysTo } from "@/features/calendar/recurrence";
import type { Priority, Task, TaskInput } from "./tasks";

const MORNING = "09:00";
type RemindMode = "none" | "morning" | "day-before" | "custom";

/** Which of the quick choices a stored moment is. */
function modeOf(remindAt: string | null, dueOn: string | null): RemindMode {
  if (!remindAt) return "none";
  const moment = new Date(remindAt).getTime();
  if (dueOn && moment === at(dueOn, MORNING).getTime()) return "morning";
  if (dueOn && moment === at(addDaysTo(dueOn, -1), MORNING).getTime()) return "day-before";
  return "custom";
}

type Props = {
  task: Task | Partial<TaskInput>;
  onClose: () => void;
  onSave: (input: TaskInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

export function TaskForm({ task, onClose, onSave, onDelete }: Props) {
  const { me, partner, coupleId } = usePlanner();
  const saved = "ownerId" in task ? task : null;
  const isMine = !saved || saved.ownerId === me.id;
  const activePartner = partner && !partner.hasLeft ? partner : null;
  const [draft, setDraft] = useState(() => {
    const remindAt = task.remindAt ? new Date(task.remindAt) : null;
    return {
      title: task.title ?? "",
      notes: task.notes ?? "",
      priority: task.priority ?? ("normal" as Priority),
      category: task.category ?? "",
      dueOn: task.dueOn ?? "",
      assignedTo: task.assignedTo ?? "",
      eventId: task.eventId ?? "",
      shared: task.shared ?? false,
      remind: modeOf(task.remindAt ?? null, task.dueOn ?? null),
      remindDay: dayKey(remindAt ?? new Date()),
      remindTime: remindAt ? timeKey(remindAt) : MORNING,
    };
  });
  const [step, setStep] = useState<"edit" | "delete">("edit");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...change }));

  function remindAt() {
    switch (draft.remind) {
      case "none":
        return null;
      case "morning":
        return at(draft.dueOn, MORNING);
      case "day-before":
        return at(addDaysTo(draft.dueOn, -1), MORNING);
      case "custom":
        return at(draft.remindDay, draft.remindTime);
    }
  }

  async function run(action: () => Promise<void>, failure: string) {
    setError(undefined);
    setBusy(true);
    try {
      await action();
    } catch {
      setError(failure);
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.title.trim()) return setError("Give it a name first.");
    // Text is saved exactly as written: no trimming, no corrections.
    void run(
      () =>
        onSave({
          id: saved?.id,
          title: draft.title,
          notes: draft.notes,
          priority: draft.priority,
          category: draft.category,
          dueOn: draft.dueOn || null,
          assignedTo: draft.shared ? draft.assignedTo || null : null,
          eventId: draft.eventId || null,
          shared: draft.shared,
          remindAt: remindAt()?.toISOString() ?? null,
        }),
      "Couldn't save it. Check your connection and try again.",
    );
  }

  if (step === "delete" && saved) {
    return (
      <Dialog title={`Delete "${saved.title}"?`} onClose={onClose}>
        <p>{saved.shared && activePartner ? `It will disappear for ${activePartner.name} too. This can't be undone.` : "This can't be undone."}</p>
        <div className="mt-5 space-y-3">
          <FormMessage error={error} />
          <div className="flex flex-wrap gap-3">
            <Button type="button" disabled={busy} onClick={() => run(() => onDelete(saved.id), "Couldn't delete it. Check your connection and try again.")}>Yes, delete it</Button>
            <Button type="button" variant="quiet" onClick={() => setStep("edit")}>Keep it</Button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={saved ? "Edit to-do" : "New to-do"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field id="task-title" label="What needs doing?" value={draft.title} maxLength={200} autoComplete="off" autoFocus={!saved} onChange={(event) => set({ title: event.target.value })} required />

        <fieldset disabled={!isMine || !coupleId}>
          <legend className="mb-1.5 text-sm font-semibold">Who can see it?</legend>
          <div className="flex flex-wrap gap-2">
            <Choice type="radio" name="task-shared" checked={!draft.shared} onChange={() => set({ shared: false })}>Only me</Choice>
            <Choice type="radio" name="task-shared" checked={draft.shared} onChange={() => set({ shared: true })}>{activePartner ? `${activePartner.name} and me` : "Both of us"}</Choice>
          </div>
          {!coupleId && <p className="mt-2 text-sm text-ink-soft">Join your accounts in Settings to share to-dos.</p>}
          {!isMine && <p className="mt-2 text-sm text-ink-soft">Only {partner?.name ?? "the person who made it"} can change this.</p>}
        </fieldset>

        {draft.shared && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">Who&apos;s on it?</legend>
            <div className="flex flex-wrap gap-2">
              <Choice type="radio" name="task-assigned" checked={!draft.assignedTo} onChange={() => set({ assignedTo: "" })}>Whoever can</Choice>
              <Choice type="radio" name="task-assigned" checked={draft.assignedTo === me.id} onChange={() => set({ assignedTo: me.id })}>Me</Choice>
              {activePartner && (
                <Choice type="radio" name="task-assigned" checked={draft.assignedTo === activePartner.id} onChange={() => set({ assignedTo: activePartner.id })}>{activePartner.name}</Choice>
              )}
            </div>
          </fieldset>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field id="task-due" label="Due (optional)" type="date" value={draft.dueOn}
            onChange={(event) => set({ dueOn: event.target.value, ...(!event.target.value && draft.remind !== "custom" && { remind: "none" as const }) })} />
          <Select id="task-priority" label="Priority" value={draft.priority} onChange={(event) => set({ priority: event.target.value as Priority })}>
            <option value="low">No rush</option>
            <option value="normal">Normal</option>
            <option value="high">Important</option>
          </Select>
        </div>

        <div className="space-y-3">
          <Select id="task-remind" label="Remind me" hint="Only for you." value={draft.remind} onChange={(event) => set({ remind: event.target.value as RemindMode })}>
            <option value="none">No reminder</option>
            {draft.dueOn && <option value="morning">That day at 9:00 AM</option>}
            {draft.dueOn && <option value="day-before">The day before at 9:00 AM</option>}
            <option value="custom">Pick a day and time</option>
          </Select>
          {draft.remind === "custom" && (
            <div className="grid grid-cols-2 gap-3">
              <Field id="task-remind-day" label="Remind me on" type="date" value={draft.remindDay} onChange={(event) => event.target.value && set({ remindDay: event.target.value })} required />
              <Field id="task-remind-time" label="At" type="time" value={draft.remindTime} onChange={(event) => event.target.value && set({ remindTime: event.target.value })} required />
            </div>
          )}
        </div>

        <PlanPicker value={draft.eventId} shared={draft.shared} partnerName={activePartner?.name} onChange={(eventId) => set({ eventId })} />
        <Field id="task-category" label="Category (optional)" value={draft.category} maxLength={40} autoComplete="off" onChange={(event) => set({ category: event.target.value })} />
        <TextArea id="task-notes" label="Notes" rows={3} value={draft.notes} onChange={(event) => set({ notes: event.target.value })} />

        <FormMessage error={error} />
        <div className="sticky bottom-0 -mx-1 flex gap-3 bg-sheet px-1 py-2">
          <Button disabled={busy} className="flex-1 sm:flex-none">{busy ? "Saving…" : "Save"}</Button>
          {saved && <Button type="button" variant="quiet" onClick={() => setStep("delete")}>Delete</Button>}
        </div>
      </form>
    </Dialog>
  );
}

type PlanPickerProps = { value: string; shared: boolean; partnerName?: string; onChange: (eventId: string) => void };

/** Upcoming plans, plus the one already linked. */
function PlanPicker({ value, shared, partnerName, onChange }: PlanPickerProps) {
  const [today] = useState(() => startOfDay(new Date()));
  const occurrences = useOccurrences(addDays(today, -31), addDays(today, 90));
  const { calendars } = usePlanner();
  const seen = new Set<string>();
  const plans = occurrences.filter(({ event, end }) => {
    if (seen.has(event.id) || (end < today && event.id !== value)) return false;
    return seen.add(event.id);
  });
  const chosen = plans.find(({ event }) => event.id === value)?.event;
  const calendar = calendars.find(({ id }) => id === chosen?.calendarId);
  const isHidden = shared && chosen && (chosen.visibility === "private" || (chosen.visibility === "calendar" && calendar && !calendar.shared));
  return (
    <Select id="task-plan" label="For a plan (optional)" value={value} onChange={(event) => onChange(event.target.value)}
      hint={isHidden && partnerName ? `${partnerName} will see this to-do, but not that plan.` : undefined}>
      <option value="">Not for a plan</option>
      {value && !chosen && <option value={value}>A plan that isn&apos;t in view</option>}
      {plans.map(({ event, title, start }) => (
        <option key={event.id} value={event.id}>{title}, {start.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</option>
      ))}
    </Select>
  );
}

"use client";

import { addHours, startOfHour } from "date-fns";
import { useState, type FormEvent } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Dialog } from "@/components/ui/dialog";
import { Button, Choice, Field, FormMessage, Select, TextArea } from "@/components/ui/form";
import { at, Repeat, ruleOf, timeKey, type RepeatDraft } from "@/features/calendar/event-form";
import { dayKey } from "@/features/calendar/occurrences";
import { parseRule } from "@/features/calendar/recurrence";
import type { Priority } from "@/features/tasks/tasks";
import type { Reminder, ReminderInput } from "./reminders";

type Props = {
  reminder?: Reminder;
  onClose: () => void;
  onSave: (input: ReminderInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

export function ReminderForm({ reminder, onClose, onSave, onDelete }: Props) {
  const { me, partner, coupleId, calendars } = usePlanner();
  const isMine = !reminder || reminder.ownerId === me.id;
  const activePartner = partner && !partner.hasLeft ? partner : null;
  const [draft, setDraft] = useState(() => {
    const when = reminder ? new Date(reminder.remindAt) : addHours(startOfHour(new Date()), 1);
    const rule = reminder?.rule ? parseRule(reminder.rule) : null;
    return {
      title: reminder?.title ?? "",
      description: reminder?.description ?? "",
      startDay: dayKey(when),
      time: timeKey(when),
      priority: reminder?.priority ?? ("normal" as Priority),
      calendarId: reminder?.calendarId ?? "",
      shared: reminder?.shared ?? false,
      notify: reminder?.notify ?? true,
      frequency: (rule?.frequency ?? "NONE") as RepeatDraft["frequency"],
      interval: rule?.interval ?? 1,
      weekdays: rule?.weekdays ?? [],
      until: rule?.until ?? "",
    };
  });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const set = (change: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...change }));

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
    if (draft.frequency !== "NONE" && draft.until && draft.until < draft.startDay) return setError("The last repeat is before the first day.");
    void run(
      () =>
        onSave({
          id: reminder?.id,
          title: draft.title,
          description: draft.description,
          remindAt: at(draft.startDay, draft.time).toISOString(),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          rule: ruleOf(draft),
          priority: draft.priority,
          notify: draft.notify,
          calendarId: draft.calendarId || null,
          shared: draft.shared,
        }),
      "Couldn't save it. Check your connection and try again.",
    );
  }

  if (deleting && reminder) {
    return (
      <Dialog title={`Delete "${reminder.title}"?`} onClose={onClose}>
        <p>
          {reminder.rule ? "It will stop repeating. " : ""}
          {reminder.shared && activePartner ? `It will disappear for ${activePartner.name} too. ` : ""}This can&apos;t be undone.
        </p>
        <div className="mt-5 space-y-3">
          <FormMessage error={error} />
          <div className="flex flex-wrap gap-3">
            <Button type="button" disabled={busy} onClick={() => run(() => onDelete(reminder.id), "Couldn't delete it. Check your connection and try again.")}>Yes, delete it</Button>
            <Button type="button" variant="quiet" onClick={() => setDeleting(false)}>Keep it</Button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={reminder ? "Edit reminder" : "New reminder"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field id="reminder-title" label="Don't let me forget…" value={draft.title} maxLength={200} autoComplete="off" autoFocus={!reminder} onChange={(event) => set({ title: event.target.value })} required />
        <div className="grid grid-cols-2 gap-3">
          <Field id="reminder-day" label="Day" type="date" value={draft.startDay} onChange={(event) => event.target.value && set({ startDay: event.target.value })} required />
          <Field id="reminder-time" label="Time" type="time" value={draft.time} onChange={(event) => event.target.value && set({ time: event.target.value })} required />
        </div>
        <Repeat draft={draft} set={set} />
        <fieldset disabled={!isMine || !coupleId}>
          <legend className="mb-1.5 text-sm font-semibold">Who is it for?</legend>
          <div className="flex flex-wrap gap-2">
            <Choice type="radio" name="reminder-shared" checked={!draft.shared} onChange={() => set({ shared: false })}>Only me</Choice>
            <Choice type="radio" name="reminder-shared" checked={draft.shared} onChange={() => set({ shared: true })}>{activePartner ? `${activePartner.name} and me` : "Both of us"}</Choice>
          </div>
          <p className="mt-2 text-sm text-ink-soft">
            {!coupleId ? "Join your accounts in Settings to share reminders." : draft.shared ? "It reminds you both. When one marks it done, it's done for both." : "Nobody else will see it."}
          </p>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Select id="reminder-priority" label="Priority" value={draft.priority} onChange={(event) => set({ priority: event.target.value as Priority })}>
            <option value="low">No rush</option>
            <option value="normal">Normal</option>
            <option value="high">Important</option>
          </Select>
          <Select id="reminder-calendar" label="Calendar" value={draft.calendarId} onChange={(event) => set({ calendarId: event.target.value })}>
            <option value="">None</option>
            {draft.calendarId && !calendars.some(({ id }) => id === draft.calendarId) && <option value={draft.calendarId}>{partner?.name}&apos;s calendar</option>}
            {calendars.map(({ id, emoji, name }) => <option key={id} value={id}>{emoji} {name}</option>)}
          </Select>
        </div>
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3">
          <input type="checkbox" checked={draft.notify} onChange={(event) => set({ notify: event.target.checked })} className="size-5 accent-accent" />
          Send a notification
        </label>
        <TextArea id="reminder-description" label="Details" rows={2} value={draft.description} onChange={(event) => set({ description: event.target.value })} />
        <FormMessage error={error} />
        <div className="sticky bottom-0 -mx-1 flex gap-3 bg-sheet px-1 py-2">
          <Button disabled={busy} className="flex-1 sm:flex-none">{busy ? "Saving…" : "Save"}</Button>
          {reminder && <Button type="button" variant="quiet" onClick={() => setDeleting(true)}>Delete</Button>}
        </div>
      </form>
    </Dialog>
  );
}

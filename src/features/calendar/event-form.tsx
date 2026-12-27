"use client";

import { addDays, addHours } from "date-fns";
import { ChevronDown } from "lucide-react";
import { useState, type FormEvent } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Button, Choice, Field, FormMessage, Select, TextArea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/dialog";
import { SharingMark } from "@/components/ui/sharing-mark";
import { REMINDERS } from "./format";
import { dayKey, fromDayKey, lastDayOf, toStored } from "./occurrences";
import { isShared, visibilityFor } from "./privacy";
import { daysBetween, addDaysTo, formatRule, parseRule, WEEKDAYS, weekdayOf, type Frequency, type Weekday } from "./recurrence";
import { exceptionOf } from "./events-provider";
import type { EventException, EventInput, EventRecord, Occurrence } from "./types";

export type FormTarget =
  | { kind: "new"; start: Date; isAllDay: boolean }
  /** The whole event, every repetition included. */
  | { kind: "event"; event: EventRecord }
  /** One day of a repeating event. */
  | { kind: "occurrence"; occurrence: Occurrence };

type Draft = {
  title: string;
  isAllDay: boolean;
  startDay: string;
  startTime: string;
  endDay: string;
  endTime: string;
  calendarId: string;
  /** Null follows the calendar, also when another one is chosen. */
  shared: boolean | null;
  description: string;
  notes: string;
  location: string;
  userIds: string[];
  guests: string;
  minutesBefore: number | null;
  frequency: Frequency | "NONE";
  interval: number;
  weekdays: Weekday[];
  until: string;
};

export const timeKey = (date: Date) => `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

export function at(day: string, time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  const date = fromDayKey(day);
  date.setHours(hours, minutes);
  return date;
}

const times = (start: Date, end: Date, isAllDay: boolean) => ({
  isAllDay,
  startDay: dayKey(start),
  // Hours ready in case "All day" is turned off.
  startTime: isAllDay ? "09:00" : timeKey(start),
  endDay: dayKey(isAllDay ? lastDayOf({ start, end }) : end),
  endTime: isAllDay ? "10:00" : timeKey(end),
});

const localTimes = ({ startsAt, endsAt, isAllDay }: EventRecord) =>
  isAllDay
    ? times(fromDayKey(startsAt.slice(0, 10)), fromDayKey(endsAt.slice(0, 10)), true)
    : times(new Date(startsAt), new Date(endsAt), false);

function draftFor(target: FormTarget, defaults: { calendarId: string; userIds: string[] }): Draft {
  const blank = {
    title: "",
    description: "",
    notes: "",
    location: "",
    guests: "",
    minutesBefore: null,
    shared: null,
    frequency: "NONE" as const,
    interval: 1,
    weekdays: [],
    until: "",
    ...defaults,
  };
  if (target.kind === "new") return { ...blank, ...times(target.start, target.isAllDay ? addDays(target.start, 1) : addHours(target.start, 1), target.isAllDay) };

  const event = target.kind === "event" ? target.event : target.occurrence.event;
  const { title, description, notes, location } = target.kind === "event" ? event : target.occurrence;
  const rule = event.rule ? parseRule(event.rule) : null;
  return {
    ...blank,
    ...(target.kind === "event" ? localTimes(event) : times(target.occurrence.start, target.occurrence.end, event.isAllDay)),
    title,
    description,
    notes,
    location,
    calendarId: event.calendarId,
    shared: event.visibility === "calendar" ? null : event.visibility === "shared",
    userIds: event.userIds,
    guests: event.guests.join(", "),
    minutesBefore: event.minutesBefore,
    ...(rule && { frequency: rule.frequency, interval: rule.interval, weekdays: rule.weekdays, until: rule.until ?? "" }),
  };
}

const FREQUENCIES: { value: Draft["frequency"]; label: string; unit: string }[] = [
  { value: "NONE", label: "Doesn't repeat", unit: "" },
  { value: "DAILY", label: "Every day", unit: "days" },
  { value: "WEEKLY", label: "Every week", unit: "weeks" },
  { value: "MONTHLY", label: "Every month", unit: "months" },
  { value: "YEARLY", label: "Every year", unit: "years" },
];

type Props = {
  target: FormTarget;
  onClose: () => void;
  onSave: (input: EventInput) => Promise<void>;
  onSaveException: (id: string, exception: EventException) => Promise<void>;
};

export function EventForm({ target, onClose, onSave, onSaveException }: Props) {
  const { me, partner, calendars } = usePlanner();
  const usable = calendars.filter(({ preset }) => preset !== "cycle");
  const original = target.kind === "new" ? null : target.kind === "event" ? target.event : target.occurrence.event;
  const isMine = !original || original.createdBy === me.id;
  // My partner's plan can move between our calendars, not into one of mine.
  const options = isMine ? usable : usable.filter(({ id, shared }) => shared || id === original.calendarId);
  const canChooseCalendar = !original || usable.some(({ id }) => id === original.calendarId);

  const [draft, setDraft] = useState(() =>
    draftFor(target, { calendarId: (usable.find(({ shared }) => shared) ?? usable[0])?.id ?? "", userIds: [] }),
  );
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));

  const calendar = calendars.find(({ id }) => id === draft.calendarId);
  const shared = draft.shared ?? isShared({ visibility: "calendar" }, calendar);
  const activePartner = partner && !partner.hasLeft ? partner : null;
  const people = [me, ...(activePartner ? [activePartner] : [])];

  /** Moving the start carries the end along, so the length stays the same. */
  function setStart(day: string, time: string) {
    if (!day || !time) return;
    const shift = at(day, time).getTime() - at(draft.startDay, draft.startTime).getTime();
    const end = new Date(at(draft.endDay, draft.endTime).getTime() + shift);
    set({
      startDay: day,
      startTime: time,
      endDay: draft.isAllDay ? addDaysTo(draft.endDay, daysBetween(draft.startDay, day)) : dayKey(end),
      endTime: draft.isAllDay ? draft.endTime : timeKey(end),
    });
  }

  async function submit(form: FormEvent) {
    form.preventDefault();
    if (!draft.title.trim()) return setError("Give it a name first.");
    const start = draft.isAllDay ? fromDayKey(draft.startDay) : at(draft.startDay, draft.startTime);
    const end = draft.isAllDay ? addDays(fromDayKey(draft.endDay), 1) : at(draft.endDay, draft.endTime);
    if (draft.isAllDay ? end <= start : end < start) return setError("It ends before it starts. Check the end.");
    if (draft.frequency !== "NONE" && draft.until && draft.until < draft.startDay) return setError("The last repeat is before the first day.");

    const [startsAt, endsAt] = [toStored(start, draft.isAllDay), toStored(end, draft.isAllDay)];
    // Text is saved exactly as written: no trimming, no corrections.
    const { title, description, notes, location } = draft;
    setError(undefined);
    setSaving(true);
    try {
      if (target.kind === "occurrence") {
        await onSaveException(target.occurrence.event.id, { ...exceptionOf(target.occurrence), title, description, notes, location, startsAt, endsAt });
        return;
      }
      const chosen = calendar ? visibilityFor(shared, calendar) : original!.visibility;
      await onSave({
        id: original?.id,
        calendarId: draft.calendarId,
        title,
        description,
        notes,
        location,
        startsAt,
        endsAt,
        isAllDay: draft.isAllDay,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        rule: ruleOf(draft),
        visibility: isMine ? chosen : original.visibility,
        userIds: draft.userIds,
        guests: draft.guests.split(",").map((name) => name.trim()).filter(Boolean),
        minutesBefore: draft.minutesBefore,
      });
    } catch {
      setError("Couldn't save it. Check your connection and try again.");
      setSaving(false);
    }
  }

  const isOneDay = target.kind === "occurrence";
  const hasDetails = Boolean(original);

  return (
    <Dialog title={target.kind === "new" ? "New plan" : isOneDay ? "Edit just this one" : original?.rule ? "Edit all of them" : "Edit plan"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field id="title" label="What's the plan?" value={draft.title} maxLength={200} autoComplete="off" autoFocus={target.kind === "new"}
          onChange={(event) => set({ title: event.target.value })} required />

        <div>
          <div className="grid grid-cols-2 gap-3">
            <Field id="start-day" label="Starts" type="date" value={draft.startDay} onChange={(event) => setStart(event.target.value, draft.startTime)} required />
            {!draft.isAllDay && <Field id="start-time" label="At" type="time" value={draft.startTime} onChange={(event) => setStart(draft.startDay, event.target.value)} required />}
            <Field id="end-day" label="Ends" type="date" min={draft.startDay} value={draft.endDay} onChange={(event) => event.target.value && set({ endDay: event.target.value })} required />
            {!draft.isAllDay && <Field id="end-time" label="At " type="time" value={draft.endTime} aria-label="Ends at" onChange={(event) => event.target.value && set({ endTime: event.target.value })} required />}
          </div>
          {!isOneDay && (
            <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-3">
              <input type="checkbox" checked={draft.isAllDay} onChange={(event) => set({ isAllDay: event.target.checked })} className="size-5 accent-accent" />
              All day
            </label>
          )}
        </div>

        {!isOneDay && canChooseCalendar && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">Calendar</legend>
            <div className="flex flex-wrap gap-2">
              {options.map((option) => (
                <Choice key={option.id} type="radio" name="calendar" checked={draft.calendarId === option.id} onChange={() => set({ calendarId: option.id })}>
                  <span aria-hidden>{option.emoji}</span> {option.name}
                </Choice>
              ))}
            </div>
          </fieldset>
        )}

        {!isOneDay && calendar && (
          <fieldset disabled={!isMine}>
            <legend className="mb-1.5 text-sm font-semibold">Who can see it?</legend>
            <div className="flex flex-wrap gap-2">
              <Choice type="radio" name="shared" checked={shared} onChange={() => set({ shared: true })}>
                {activePartner ? `${activePartner.name} and me` : "Both of us"}
              </Choice>
              <Choice type="radio" name="shared" checked={!shared} onChange={() => set({ shared: false })}>Only me</Choice>
            </div>
            <p className="mt-2 flex items-start gap-2 text-sm text-ink-soft">
              <SharingMark shared={shared} />
              {!isMine
                ? `Only ${partner?.name ?? "the person who made it"} can change this.`
                : shared === calendar.shared
                  ? `${calendar.name} is ${calendar.shared ? "shared" : "private"}, so this is too.`
                  : shared
                    ? `Just this plan is shared. The rest of ${calendar.name} stays private.`
                    : `It lives in ${calendar.name}, but nobody else will see it. Shh.`}
            </p>
          </fieldset>
        )}

        <details open={hasDetails} className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-accent [&::-webkit-details-marker]:hidden">
            <ChevronDown size={18} aria-hidden className="transition-transform group-open:rotate-180" />
            Place, people, reminder and more
          </summary>
          <div className="space-y-5 pt-3">
            <Field id="location" label="Where" value={draft.location} autoComplete="off" onChange={(event) => set({ location: event.target.value })} />
            {!isOneDay && (
              <>
                <fieldset>
                  <legend className="mb-1.5 text-sm font-semibold">Who&apos;s going?</legend>
                  <div className="flex flex-wrap gap-2">
                    {people.map(({ id, name }) => (
                      <Choice key={id} type="checkbox" checked={draft.userIds.includes(id)}
                        onChange={(event) => set({ userIds: event.target.checked ? [...draft.userIds, id] : draft.userIds.filter((other) => other !== id) })}>
                        {id === me.id ? "Me" : name}
                      </Choice>
                    ))}
                  </div>
                </fieldset>
                <Field id="guests" label="Anyone else?" hint="Separate names with commas." value={draft.guests} autoComplete="off" onChange={(event) => set({ guests: event.target.value })} />
                <Select id="reminder" label="Remind me" hint={draft.isAllDay ? "Only for you. All-day plans count from 9:00 AM." : "Only for you."}
                  value={draft.minutesBefore ?? ""} onChange={(event) => set({ minutesBefore: event.target.value === "" ? null : Number(event.target.value) })}>
                  <option value="">No reminder</option>
                  {REMINDERS.map(({ minutes, label }) => <option key={minutes} value={minutes}>{label}</option>)}
                </Select>
                <Repeat draft={draft} set={set} />
              </>
            )}
            <TextArea id="description" label="Description" rows={2} value={draft.description} onChange={(event) => set({ description: event.target.value })} />
            <TextArea id="notes" label="Notes" rows={3} hint={shared ? "Your partner can read these too." : "Only you can read these."} value={draft.notes} onChange={(event) => set({ notes: event.target.value })} />
          </div>
        </details>

        <FormMessage error={error} />
        <div className="sticky bottom-0 -mx-1 flex gap-3 bg-sheet px-1 py-2">
          <Button disabled={saving} className="flex-1 sm:flex-none">{saving ? "Saving…" : "Save"}</Button>
          <Button type="button" variant="quiet" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}

export type RepeatDraft = Pick<Draft, "startDay" | "frequency" | "interval" | "weekdays" | "until">;

/** The stored rule for what the form says, or null if it does not repeat. */
export function ruleOf({ frequency, interval, weekdays, startDay, until }: RepeatDraft) {
  if (frequency === "NONE") return null;
  return formatRule({
    frequency,
    interval,
    weekdays: frequency === "WEEKLY" ? [...new Set([...weekdays, weekdayOf(startDay)])] : [],
    until: until || null,
  });
}

export function Repeat({ draft, set }: { draft: RepeatDraft; set: (change: Partial<RepeatDraft>) => void }) {
  const unit = FREQUENCIES.find(({ value }) => value === draft.frequency)!.unit;
  const startWeekday = weekdayOf(draft.startDay);
  return (
    <div className="space-y-3">
      <Select id="repeat" label="Repeats" value={draft.frequency} onChange={(event) => set({ frequency: event.target.value as Draft["frequency"] })}>
        {FREQUENCIES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </Select>
      {draft.frequency === "WEEKLY" && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">On</legend>
          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAYS.map((weekday) => (
              <Choice key={weekday} type="checkbox" className="justify-center px-0!" aria-label={weekday} disabled={weekday === startWeekday}
                checked={weekday === startWeekday || draft.weekdays.includes(weekday)}
                onChange={(event) => set({ weekdays: event.target.checked ? [...draft.weekdays, weekday] : draft.weekdays.filter((other) => other !== weekday) })}>
                {weekday[0] + weekday[1].toLowerCase()}
              </Choice>
            ))}
          </div>
        </fieldset>
      )}
      {draft.frequency !== "NONE" && (
        <div className="grid grid-cols-2 gap-3">
          <Field id="interval" label={`Every how many ${unit}?`} type="number" inputMode="numeric" min={1} max={99} value={draft.interval || ""}
            onChange={(event) => set({ interval: Math.min(99, Math.trunc(event.target.valueAsNumber) || 0) })} required />
          <Field id="until" label="Last day (optional)" type="date" min={draft.startDay} value={draft.until} onChange={(event) => set({ until: event.target.value })} />
        </div>
      )}
    </div>
  );
}

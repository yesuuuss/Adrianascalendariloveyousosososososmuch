"use client";

import { CalendarDays, Flag, Repeat2 } from "lucide-react";
import { usePlanner } from "@/components/shell/planner-provider";
import { PrivacyMark } from "@/features/calendar/event-look";
import { useEvents } from "@/features/calendar/events-provider";
import { describeRule } from "@/features/calendar/recurrence";
import { useLists } from "@/features/tasks/lists-provider";
import { Tick } from "@/features/tasks/task-row";
import { clockTime, relativeDay } from "@/lib/dates";
import type { ReminderItem } from "./reminders";

export function ReminderList({ items, now }: { items: ReminderItem[]; now: Date }) {
  return <ul className="divide-y divide-line">{items.map((item) => <Row key={item.key} item={item} now={now} />)}</ul>;
}

function Row({ item, now }: { item: ReminderItem; now: Date }) {
  const { calendars } = usePlanner();
  const { open } = useEvents();
  const { openTask, openReminder, toggleTask, finishReminder } = useLists();
  const { title, when, shared, isWaiting } = item;
  const calendar = item.source === "reminder" && calendars.find(({ id }) => id === item.reminder.calendarId);

  function show() {
    if (item.source === "event") open(item.occurrence);
    else if (item.source === "task") openTask(item.task);
    else openReminder(item.reminder);
  }

  return (
    <li className="flex items-start gap-3 py-3">
      {item.source === "event" ? (
        <span className="grid size-6 shrink-0 place-items-center text-accent"><CalendarDays size={18} aria-hidden /></span>
      ) : (
        <Tick done={false} label={`Done: ${title}`} onClick={() => (item.source === "task" ? toggleTask(item.task) : finishReminder(item.reminder))} />
      )}
      <button type="button" onClick={show} className="min-w-0 flex-1 text-left">
        <span className="block font-medium break-words">{title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-ink-soft">
          <span className={isWaiting ? "font-semibold text-accent" : ""}>{relativeDay(when, now)}, {clockTime(when)}</span>
          {item.source === "reminder" && item.reminder.priority === "high" && <span className="flex items-center gap-1"><Flag size={13} aria-hidden /> Important</span>}
          {item.source === "reminder" && item.reminder.rule && <span className="flex items-center gap-1"><Repeat2 size={13} aria-hidden /> {describeRule(item.reminder.rule)}</span>}
          {item.source !== "reminder" && <span>{item.source === "event" ? "For a plan" : "For a to-do"}</span>}
          {calendar && <span>{calendar.emoji} {calendar.name}</span>}
        </span>
      </button>
      <span className="pt-1"><PrivacyMark shared={shared} /></span>
    </li>
  );
}

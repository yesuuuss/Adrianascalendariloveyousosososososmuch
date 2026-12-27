"use client";

import { addDays, startOfDay } from "date-fns";
import { CalendarHeart, CheckSquare, Heart, Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { demoDay } from "@/demo/demo-data";
import { nicknameOfTheDay } from "@/features/account/nicknames";
import { suggestedStart } from "@/features/calendar/day-page";
import { PrivacyMark, useEventLook } from "@/features/calendar/event-look";
import { useEvents, useOccurrences } from "@/features/calendar/events-provider";
import { dayKey, fromDayKey, occurrencesOn } from "@/features/calendar/occurrences";
import type { Occurrence } from "@/features/calendar/types";
import { ReminderList } from "@/features/reminders/reminder-list";
import { useReminders } from "@/features/reminders/use-reminders";
import { useLists } from "@/features/tasks/lists-provider";
import { TaskRow } from "@/features/tasks/task-row";
import { matches, sortTasks, stateOf } from "@/features/tasks/tasks";
import { clockTime, longDate, relativeDay } from "@/lib/dates";
import { useNow } from "@/lib/use-now";
import { EMPTY_DAY, type DayOverview, type StickyColor } from "./day-overview";
import { greetingFor } from "./greeting";

const LOOK_AHEAD = 60;
const HOME_ITEMS = 4;

const PAPER: Record<StickyColor, string> = {
  butter: "bg-paper-butter",
  blush: "bg-paper-blush",
  sky: "bg-paper-sky",
  lilac: "bg-paper-lilac",
  mint: "bg-paper-mint",
  peach: "bg-paper-peach",
};
const TILT = ["-rotate-2", "rotate-1", "-rotate-1"];

/** An open planner: the day on the left page, the two of you on the right. */
export function HomeSpread() {
  const now = useNow();
  if (!now) return <div className="min-h-[60dvh]" aria-busy />;
  return <Spread now={now} />;
}

function Spread({ now }: { now: Date }) {
  const { isPreview } = usePlanner();
  const { status } = useEvents();
  const today = startOfDay(now);
  const upcoming = useOccurrences(today, addDays(today, LOOK_AHEAD));
  const day = isPreview ? demoDay(now) : EMPTY_DAY;

  return (
    <div className="grid lg:min-h-[calc(100dvh-2rem)] lg:grid-cols-2">
      <div className="p-6 lg:p-10">
        <Greeting now={now} />
        <Today plans={occurrencesOn(upcoming, now)} now={now} status={status} />
        <ToDos now={now} />
        <DontForget now={now} />
        <ComingUp day={day} upcoming={upcoming} now={now} />
      </div>
      <div className="border-line p-6 max-lg:border-t lg:border-l lg:p-10">
        <ForYou message={day.message} now={now} />
        <Stickies stickies={day.stickies} />
      </div>
    </div>
  );
}

/** A nickname is something the partner wrote, so it appears handwritten. */
function Greeting({ now }: { now: Date }) {
  const { me, nicknamesForMe } = usePlanner();
  const nickname = nicknameOfTheDay(nicknamesForMe, now);
  const { hello, emoji } = greetingFor(now);
  return (
    <>
      <h1 className="text-3xl leading-tight font-bold tracking-tight text-balance lg:text-4xl">
        {hello}, {nickname ? <span className="font-hand font-medium">{nickname}</span> : me.name} {emoji}
      </h1>
      <p className="mt-1.5 text-ink-soft">{longDate(now)}</p>
    </>
  );
}

function Block({ title, first = false, children }: { title: string; first?: boolean; children: ReactNode }) {
  return (
    <section className={first ? "" : "mt-8"}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Today({ plans, now, status }: { plans: Occurrence[]; now: Date; status: string }) {
  const { open, create } = useEvents();
  const lookOf = useEventLook();
  const next = plans.find(({ event, end }) => !event.isAllDay && end > now);
  const together = plans.filter(({ event }) => lookOf(event).shared).length;

  return (
    <Block title="Today">
      {plans.length === 0 && (
        <p className="text-ink-soft">
          {status === "loading" ? "Loading…" : status === "failed" ? "Couldn't load your plans. Check your connection." : "Nothing on the calendar. Todo tranquilo."}
        </p>
      )}
      {plans.length > 0 && (
        <p className="-mt-2 mb-1 text-sm text-ink-soft">
          {plans.length === 1 ? "1 plan" : `${plans.length} plans`}
          {together > 0 && `, ${together} shared`}
        </p>
      )}
      <ol>
        {plans.map((plan) => {
          const { calendar, color, shared } = lookOf(plan.event);
          const isPast = plan.end <= now;
          return (
            <li key={plan.key} className="border-t border-line first:border-t-0">
              <button type="button" onClick={() => open(plan)} className="flex w-full gap-3 rounded-lg py-3 text-left hover:bg-well">
                <span className="w-20 shrink-0 text-sm leading-6 text-ink-soft tabular-nums">{plan.event.isAllDay ? "All day" : clockTime(plan.start)}</span>
                <span className="w-1 shrink-0 rounded-full" style={{ background: color }} />
                <span className={`min-w-0 flex-1 ${isPast ? "text-ink-soft" : ""}`}>
                  <span className="block font-semibold break-words"><span aria-hidden>{calendar?.emoji}</span> {plan.title}</span>
                  {plan.location && <span className="block text-sm text-ink-soft">{plan.location}</span>}
                  {plan === next && <span className="block text-sm font-medium text-accent">{plan.start <= now ? "Right now" : "Up next"}</span>}
                </span>
                <span className="pt-1 pr-1"><PrivacyMark shared={shared} /></span>
              </button>
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={() => create(suggestedStart(now))} className="mt-1 flex min-h-11 items-center gap-2 font-medium text-accent">
        <Plus size={18} aria-hidden /> Add a plan
      </button>
    </Block>
  );
}

/** Only what is due by today, late ones first. The rest is on its own page. */
function ToDos({ now }: { now: Date }) {
  const { me } = usePlanner();
  const { tasks } = useLists();
  const today = dayKey(now);
  const due = sortTasks(tasks.filter((task) => matches(task, "today", today, me.id) && (task.assignedTo === null || task.assignedTo === me.id)));
  if (due.length === 0) return null;
  return (
    <Block title="Cosas que hacer">
      <ul className="-mt-2 divide-y divide-line">{due.slice(0, HOME_ITEMS).map((task) => <TaskRow key={task.id} task={task} today={today} />)}</ul>
      {due.length > HOME_ITEMS && <Link href="/tasks?filter=today" className="flex min-h-11 items-center font-medium text-accent">{due.length - HOME_ITEMS} more</Link>}
    </Block>
  );
}

function DontForget({ now }: { now: Date }) {
  const items = useReminders(now);
  if (items.length === 0) return null;
  return (
    <Block title="Don't forget">
      <div className="-mt-2"><ReminderList items={items.slice(0, HOME_ITEMS)} now={now} /></div>
      {items.length > HOME_ITEMS && <Link href="/reminders" className="flex min-h-11 items-center font-medium text-accent">All reminders</Link>}
    </Block>
  );
}

function ComingUp({ day, upcoming, now }: { day: DayOverview; upcoming: Occurrence[]; now: Date }) {
  const lookOf = useEventLook();
  const { tasks } = useLists();
  const plan = upcoming.find(({ event, start }) => start >= addDays(startOfDay(now), 1) && lookOf(event).shared);
  const task = sortTasks(tasks).find((item) => stateOf(item, dayKey(now)) === "later");

  const items = [
    { icon: Heart, kind: "Our next plan", href: `/calendar?view=day&date=${plan && dayKey(plan.start)}`, item: plan && { title: plan.title, when: plan.start, shared: true } },
    { icon: CheckSquare, kind: "Next to-do", href: `/tasks?task=${task?.id}`, item: task && { title: task.title, when: fromDayKey(task.dueOn!), shared: task.shared } },
    { icon: CalendarHeart, kind: "Next important date", href: "/dates", item: day.importantDate },
  ].flatMap(({ item, ...rest }) => (item ? [{ ...rest, item }] : []));

  return (
    <Block title="Coming up">
      {items.length === 0 && <p className="text-ink-soft">Nothing yet. Time to plan something bonito.</p>}
      {items.length > 0 && (
        <ul className="rounded-2xl bg-well p-1.5">
          {items.map(({ icon: Icon, kind, href, item }) => (
            <li key={kind}>
              <Link href={href} className="flex items-center gap-3 rounded-xl p-3 hover:bg-sheet">
                <Icon size={20} className="shrink-0 text-accent" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-ink-soft">{kind}</span>
                  <span className="block font-medium break-words">
                    {relativeDay(item.when, now)}: {item.title}
                  </span>
                </span>
                <PrivacyMark shared={item.shared} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

function ForYou({ message, now }: { message: DayOverview["message"]; now: Date }) {
  const { partner } = usePlanner();
  return (
    <Block title="Para ti ❤️" first>
      {message ? (
        <figure className="rounded-2xl rounded-bl-sm bg-accent-soft p-6">
          <blockquote className="font-hand text-2xl leading-snug text-pretty lg:text-[1.75rem]">{message.body}</blockquote>
          <figcaption className="mt-4 text-sm">
            <span className="font-semibold">{message.author}</span>, {relativeDay(message.sentAt, now).toLowerCase()} at {clockTime(message.sentAt)}
          </figcaption>
        </figure>
      ) : (
        <p className="rounded-2xl rounded-bl-sm bg-accent-soft p-6">
          {partner ? (
            `Notes from ${partner.name} will show up here.`
          ) : (
            <>
              Notes from your person will show up here.{" "}
              <Link href="/settings" className="font-semibold text-accent underline underline-offset-4">Join our accounts</Link>
            </>
          )}
        </p>
      )}
    </Block>
  );
}

function Stickies({ stickies }: { stickies: DayOverview["stickies"] }) {
  return (
    <Block title="Sticky notes">
      {stickies.length === 0 && <p className="text-ink-soft">No stickies yet.</p>}
      <ul className="grid grid-cols-2 gap-4 pt-1 sm:grid-cols-3">
        {stickies.map((sticky, index) => (
          <li key={sticky.id}
            className={`flex aspect-square items-center rounded-sm p-4 font-hand text-lg leading-snug text-paper-ink shadow-[0_6px_10px_-6px_rgb(44_36_64/0.35)] ${PAPER[sticky.color]} ${TILT[index % TILT.length]}`}>
            {sticky.body}
          </li>
        ))}
      </ul>
    </Block>
  );
}

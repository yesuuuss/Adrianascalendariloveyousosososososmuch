"use client";

import { Bell, CalendarHeart, CheckSquare, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useCalendarFilter } from "@/components/shell/calendar-filter";
import { SharingMark } from "@/components/ui/sharing-mark";
import { DEMO_PERSON, demoCalendars, demoDay } from "@/demo/demo-data";
import { clockTime, greetingFor, longDate, relativeDay } from "@/lib/dates";
import { useNow } from "@/lib/use-now";

type Day = ReturnType<typeof demoDay>;

const STICKY_STYLES = {
  blush: "bg-paper-blush -rotate-2",
  sky: "bg-paper-sky rotate-1",
  butter: "bg-paper-butter -rotate-1",
};

/** An open planner: the day on the left page, the two of you on the right. */
export function HomeSpread() {
  const now = useNow();
  if (!now) return <div className="min-h-[60dvh]" aria-busy />;
  const day = demoDay(now);

  return (
    <div className="grid lg:min-h-[calc(100dvh-2rem)] lg:grid-cols-2">
      <div className="p-6 lg:p-10">
        <h1 className="text-3xl leading-tight font-bold tracking-tight text-balance lg:text-4xl">
          {greetingFor(now)}, {DEMO_PERSON} ❤️
        </h1>
        <p className="mt-1.5 text-ink-soft">{longDate(now)}</p>
        <Today events={day.events} now={now} />
        <ComingUp day={day} now={now} />
      </div>
      <div className="border-line p-6 max-lg:border-t lg:border-l lg:p-10">
        <ForYou message={day.message} now={now} />
        <Stickies stickies={day.stickies} />
      </div>
    </div>
  );
}

function Today({ events, now }: { events: Day["events"]; now: Date }) {
  const { hidden } = useCalendarFilter();
  const visible = events.filter((event) => !hidden.has(event.calendarId));
  const next = visible.find((event) => event.endsAt > now);

  return (
    <section aria-labelledby="today-title" className="mt-8">
      <h2 id="today-title" className="text-lg font-semibold">Tu día</h2>
      {visible.length === 0 ? (
        <p className="mt-3 text-ink-soft">No hay eventos en los calendarios que tienes visibles.</p>
      ) : (
        <ol className="mt-3">
          {visible.map((event) => {
            const calendar = demoCalendars.find(({ id }) => id === event.calendarId)!;
            const isPast = event.endsAt <= now;
            return (
              <li key={event.id} className="flex gap-3 border-t border-line py-3 first:border-t-0">
                <time dateTime={event.startsAt.toISOString()} className="w-20 shrink-0 text-sm leading-6 text-ink-soft tabular-nums">
                  {clockTime(event.startsAt)}
                </time>
                <span className="w-1 shrink-0 rounded-full" style={{ background: calendar.color }} />
                <div className={`min-w-0 flex-1 ${isPast ? "text-ink-soft" : ""}`}>
                  <p className="font-semibold">
                    <span aria-hidden>{calendar.emoji}</span> {event.title}
                  </p>
                  {event.location && <p className="text-sm text-ink-soft">{event.location}</p>}
                  {event === next && <p className="text-sm font-medium text-accent">{event.startsAt <= now ? "Ahora" : "Lo que sigue"}</p>}
                </div>
                <SharingMark shared={calendar.shared} />
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function ComingUp({ day, now }: { day: Day; now: Date }) {
  const items: { icon: LucideIcon; kind: string; href: string; item: Day["task"] }[] = [
    { icon: CheckSquare, kind: "Próxima tarea", href: "/tasks", item: day.task },
    { icon: Bell, kind: "Próximo recordatorio", href: "/reminders", item: day.reminder },
    { icon: CalendarHeart, kind: "Próxima fecha importante", href: "/dates", item: day.importantDate },
  ];
  return (
    <section aria-labelledby="coming-title" className="mt-8">
      <h2 id="coming-title" className="text-lg font-semibold">Lo que viene</h2>
      <ul className="mt-3 rounded-2xl bg-well p-1.5">
        {items.map(({ icon: Icon, kind, href, item }) => (
          <li key={kind}>
            <Link href={href} className="flex items-center gap-3 rounded-xl p-3 hover:bg-sheet">
              <Icon size={20} className="shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-ink-soft">{kind}</span>
                <span className="block font-medium">
                  {relativeDay(item.when, now)}: {item.title}
                </span>
              </span>
              <SharingMark shared={item.shared} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ForYou({ message, now }: { message: Day["message"]; now: Date }) {
  return (
    <section aria-labelledby="for-you-title">
      <h2 id="for-you-title" className="text-lg font-semibold">Para ti ❤️</h2>
      <figure className="mt-3 rounded-2xl rounded-bl-sm bg-accent-soft p-6">
        <blockquote className="font-hand text-2xl leading-snug text-pretty lg:text-[1.75rem]">{message.body}</blockquote>
        <figcaption className="mt-4 text-sm">
          <span className="font-semibold">{message.author}</span>, {relativeDay(message.sentAt, now).toLowerCase()} a las {clockTime(message.sentAt)}
        </figcaption>
      </figure>
    </section>
  );
}

function Stickies({ stickies }: { stickies: Day["stickies"] }) {
  return (
    <section aria-labelledby="stickies-title" className="mt-8">
      <h2 id="stickies-title" className="text-lg font-semibold">Sticky notes recientes</h2>
      <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {stickies.map((sticky) => (
          <li key={sticky.id}
            className={`flex aspect-square items-center rounded-sm p-4 font-hand text-lg leading-snug text-paper-ink shadow-[0_6px_10px_-6px_rgb(44_36_64/0.35)] ${STICKY_STYLES[sticky.color]}`}>
            {sticky.body}
          </li>
        ))}
      </ul>
    </section>
  );
}

"use client";

import { Bell, CalendarHeart, CheckSquare } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { SharingMark } from "@/components/ui/sharing-mark";
import { demoDay } from "@/demo/demo-data";
import { nicknameOfTheDay } from "@/features/account/nicknames";
import { clockTime, greetingFor, longDate, relativeDay } from "@/lib/dates";
import { useNow } from "@/lib/use-now";
import { EMPTY_DAY, type DayOverview, type StickyColor } from "./day-overview";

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
  const { isPreview } = usePlanner();
  const now = useNow();
  if (!now) return <div className="min-h-[60dvh]" aria-busy />;
  const day = isPreview ? demoDay(now) : EMPTY_DAY;

  return (
    <div className="grid lg:min-h-[calc(100dvh-2rem)] lg:grid-cols-2">
      <div className="p-6 lg:p-10">
        <Greeting now={now} />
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

/** A nickname is something the partner wrote, so it appears handwritten. */
function Greeting({ now }: { now: Date }) {
  const { me, nicknamesForMe } = usePlanner();
  const nickname = nicknameOfTheDay(nicknamesForMe, now);
  return (
    <>
      <h1 className="text-3xl leading-tight font-bold tracking-tight text-balance lg:text-4xl">
        {greetingFor(now)}, {nickname ? <span className="font-hand font-medium">{nickname}</span> : me.name} ❤️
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

function Today({ events, now }: { events: DayOverview["events"]; now: Date }) {
  const { calendars, hidden } = usePlanner();
  const visible = events.filter((event) => !hidden.has(event.calendarId));
  const next = visible.find((event) => event.endsAt > now);

  if (visible.length === 0) {
    return (
      <Block title="Tu día">
        <p className="text-ink-soft">
          {events.length > 0 ? "No hay eventos en los calendarios que tienes visibles." : "No tienes eventos hoy."}
        </p>
      </Block>
    );
  }
  return (
    <Block title="Tu día">
      <ol>
        {visible.map((event) => {
          const calendar = calendars.find(({ id }) => id === event.calendarId);
          const isPast = event.endsAt <= now;
          return (
            <li key={event.id} className="flex gap-3 border-t border-line py-3 first:border-t-0">
              <time dateTime={event.startsAt.toISOString()} className="w-20 shrink-0 text-sm leading-6 text-ink-soft tabular-nums">
                {clockTime(event.startsAt)}
              </time>
              <span className="w-1 shrink-0 rounded-full" style={{ background: calendar?.color ?? "var(--accent)" }} />
              <div className={`min-w-0 flex-1 ${isPast ? "text-ink-soft" : ""}`}>
                <p className="font-semibold">
                  <span aria-hidden>{calendar?.emoji}</span> {event.title}
                </p>
                {event.location && <p className="text-sm text-ink-soft">{event.location}</p>}
                {event === next && <p className="text-sm font-medium text-accent">{event.startsAt <= now ? "Ahora" : "Lo que sigue"}</p>}
              </div>
              <SharingMark shared={calendar?.shared ?? true} />
            </li>
          );
        })}
      </ol>
    </Block>
  );
}

function ComingUp({ day, now }: { day: DayOverview; now: Date }) {
  const items = [
    { icon: CheckSquare, kind: "Próxima tarea", href: "/tasks", item: day.task },
    { icon: Bell, kind: "Próximo recordatorio", href: "/reminders", item: day.reminder },
    { icon: CalendarHeart, kind: "Próxima fecha importante", href: "/dates", item: day.importantDate },
  ].flatMap(({ item, ...rest }) => (item ? [{ ...rest, item }] : []));

  return (
    <Block title="Lo que viene">
      {items.length === 0 && <p className="text-ink-soft">Nada pendiente por ahora.</p>}
      {items.length > 0 && (
        <ul className="rounded-2xl bg-well p-1.5">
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
            <span className="font-semibold">{message.author}</span>, {relativeDay(message.sentAt, now).toLowerCase()} a las {clockTime(message.sentAt)}
          </figcaption>
        </figure>
      ) : (
        <p className="rounded-2xl rounded-bl-sm bg-accent-soft p-6">
          {partner ? (
            `Aquí aparecerán las notas que te deje ${partner.name}.`
          ) : (
            <>
              Aquí aparecerán las notas de tu pareja.{" "}
              <Link href="/settings" className="font-semibold text-accent underline underline-offset-4">Unir nuestras cuentas</Link>
            </>
          )}
        </p>
      )}
    </Block>
  );
}

function Stickies({ stickies }: { stickies: DayOverview["stickies"] }) {
  return (
    <Block title="Sticky notes recientes">
      {stickies.length === 0 && <p className="text-ink-soft">Todavía no hay sticky notes.</p>}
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

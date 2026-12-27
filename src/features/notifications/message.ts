import type { NotificationFacts } from "./kinds";

export type NotificationMessage = { icon: string; title: string; body: string; url: string };

/** One place for the words and the destination, for the bell and for push. */
export function messageFor({ kind, actorName, subjectId, subjectTitle, occurrenceOn, amount }: NotificationFacts): NotificationMessage {
  const someone = actorName ?? "Your person";
  const about = (fallback: string) => subjectTitle ?? fallback;
  switch (kind) {
    case "event_reminder":
      return { icon: "⏰", title: "Don't forget tu plan", body: about("Tap to see which one."), url: `/calendar?view=day&date=${occurrenceOn}&plan=${subjectId}` };
    case "task_reminder":
      return { icon: "⏰", title: "Don't forget this one", body: about("Something on your list."), url: `/tasks?task=${subjectId}` };
    case "reminder":
      return { icon: "⏰", title: "Reminder para ti", body: about("Tap to see it."), url: `/reminders?reminder=${subjectId}` };
    case "tasks_due":
      return { icon: "✅", title: amount === 1 ? "You have 1 thing due today" : `You have ${amount} things due today`, body: "You got this.", url: "/tasks?filter=today" };
    case "task_assigned":
      return { icon: "📝", title: `${someone} put something on your list`, body: about("Tap to see it."), url: `/tasks?task=${subjectId}` };
    case "love_note":
      return { icon: "💌", title: `${someone} te dejó una nota`, body: "Tap to read it.", url: `/us?note=${subjectId}` };
    case "sticky_note":
      return { icon: "📌", title: `${someone} left you a sticky`, body: "Tap to see it.", url: `/notes?sticky=${subjectId}` };
    case "important_date":
      return { icon: "🎂", title: "A date to remember", body: about("Tap to see which one."), url: `/dates?date=${subjectId}` };
    case "test":
      return { icon: "👋", title: "It works", body: "Notifications reach this device.", url: "/settings" };
  }
}

/** Several notes in a row replace each other instead of piling up. */
export const pushTag = ({ kind, id }: Pick<NotificationFacts, "kind" | "id">) => (kind === "love_note" || kind === "sticky_note" ? kind : id);

/** What travels, encrypted, to the service worker in public/sw.js. */
export function pushPayload(facts: NotificationFacts) {
  const { icon, title, body, url } = messageFor(facts);
  return { title: `${icon} ${title}`, body, url, tag: pushTag(facts) };
}

"use client";

import { isSameDay } from "date-fns";
import { Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/form";
import { useLists } from "@/features/tasks/lists-provider";
import { useNow } from "@/lib/use-now";
import { ReminderList } from "./reminder-list";
import { useReminders } from "./use-reminders";

export function RemindersPage() {
  const now = useNow();
  if (!now) return <div className="min-h-[60dvh]" aria-busy />;
  return <Reminders now={now} />;
}

function Reminders({ now }: { now: Date }) {
  const { openReminder, status, retry } = useLists();
  const items = useReminders(now);
  const groups = [
    { label: "Still waiting", items: items.filter(({ isWaiting }) => isWaiting) },
    { label: "Today", items: items.filter(({ isWaiting, when }) => !isWaiting && isSameDay(when, now)) },
    { label: "Coming up", items: items.filter(({ isWaiting, when }) => !isWaiting && !isSameDay(when, now)) },
  ];
  return (
    <div className="max-w-3xl p-6 lg:p-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Reminders</h1>
        <Button type="button" onClick={() => openReminder()} className="gap-2"><Plus size={18} aria-hidden /> New reminder</Button>
      </header>
      <p className="mt-2 text-ink-soft">Yours, and the ones you set on plans and to-dos.</p>
      <LinkedReminder />
      {status === "failed" && (
        <p role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-accent-soft px-4 py-2 text-sm font-medium">
          Couldn&apos;t load your reminders. Check your connection.
          <button type="button" onClick={retry} className="min-h-11 font-bold text-accent underline underline-offset-4">Try again</button>
        </p>
      )}
      {status === "loading" && <p className="mt-8 text-ink-soft">Loading…</p>}
      {status === "ready" && items.length === 0 && <p className="mt-8 text-ink-soft">Nothing to remember right now. Qué paz.</p>}
      {groups.map(({ label, items: group }) =>
        group.length === 0 ? null : (
          <section key={label} aria-label={label} className="mt-8">
            <h2 className={`text-lg font-semibold ${label === "Still waiting" ? "text-accent" : ""}`}>{label}</h2>
            <ReminderList items={group} now={now} />
          </section>
        ),
      )}
    </div>
  );
}

/** A tapped notification opens its reminder. */
function LinkedReminder() {
  const params = useSearchParams();
  const router = useRouter();
  const { reminders, status, openReminder } = useLists();
  const id = params.get("reminder");
  const reminder = reminders.find((item) => item.id === id);

  useEffect(() => {
    if (!reminder) return;
    openReminder(reminder);
    router.replace("/reminders", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link, not on every render of the provider
  }, [reminder?.id, router]);

  if (!id || reminder || status !== "ready") return null;
  return <p role="status" className="mt-4 rounded-xl bg-well px-4 py-3 text-sm">That reminder is already done or isn&apos;t here anymore.</p>;
}

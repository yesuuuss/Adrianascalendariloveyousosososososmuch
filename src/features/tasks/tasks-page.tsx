"use client";

import { SlidersHorizontal } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Button } from "@/components/ui/form";
import { SharingMark } from "@/components/ui/sharing-mark";
import { nicknameOfTheDay } from "@/features/account/nicknames";
import { dayKey } from "@/features/calendar/occurrences";
import { useNow } from "@/lib/use-now";
import { useLists } from "./lists-provider";
import { TaskRow } from "./task-row";
import { FILTERS, matches, sortTasks, stateOf, type Task, type TaskFilter } from "./tasks";

export function TasksPage() {
  const now = useNow();
  if (!now) return <div className="min-h-[60dvh]" aria-busy />;
  return <Tasks today={dayKey(now)} />;
}

/** Two pages of the planner: what is only mine, and what is ours. */
function Tasks({ today }: { today: string }) {
  const { me, partner, coupleId } = usePlanner();
  const { tasks, status, retry } = useLists();
  const params = useSearchParams();
  const router = useRouter();
  const filter = FILTERS.find((name) => name === params.get("filter")) ?? "open";
  const labels: Record<TaskFilter, string> = {
    open: "To do",
    today: "Today",
    week: "This week",
    mine: "Mine",
    theirs: partner ? `${partner.name}'s` : "Theirs",
    done: "Done",
    all: "All",
  };
  const shown = sortTasks(tasks.filter((task) => matches(task, filter, today, me.id)));

  return (
    <div className="flex flex-col lg:min-h-[calc(100dvh-2rem)]">
      <header className="p-6 pb-4 lg:px-10 lg:pt-10">
        <h1 className="text-3xl font-bold tracking-tight">Things to do</h1>
        <div role="group" aria-label="Filter" className="-mx-6 mt-4 flex gap-1.5 overflow-x-auto px-6 pb-1 lg:mx-0 lg:px-0">
          {(Object.keys(labels) as TaskFilter[]).map((name) => (
            <button key={name} type="button" aria-pressed={filter === name} onClick={() => router.replace(`/tasks?filter=${name}`, { scroll: false })}
              className={`min-h-11 shrink-0 rounded-xl px-4 text-sm lg:min-h-9 ${filter === name ? "bg-accent font-semibold text-on-accent" : "bg-well text-ink-soft hover:text-ink"}`}>
              {labels[name]}
            </button>
          ))}
        </div>
        <LinkedTask />
        {status === "failed" && (
          <p role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-accent-soft px-4 py-2 text-sm font-medium">
            Couldn&apos;t load your lists. Check your connection.
            <button type="button" onClick={retry} className="min-h-11 font-bold text-accent underline underline-offset-4">Try again</button>
          </p>
        )}
      </header>
      <div className="grid flex-1 border-t border-line lg:grid-cols-2">
        <Page title="Only mine" shared={false} tasks={shown.filter((task) => !task.shared)} {...{ today, filter, status }} />
        <Page title="Ours" shared tasks={shown.filter((task) => task.shared)} canAdd={coupleId !== null} {...{ today, filter, status }} />
      </div>
    </div>
  );
}

/** A tapped notification opens its to-do. */
function LinkedTask() {
  const params = useSearchParams();
  const router = useRouter();
  const { tasks, status, openTask } = useLists();
  const id = params.get("task");
  const task = tasks.find((item) => item.id === id);

  useEffect(() => {
    if (!task) return;
    openTask(task);
    router.replace("/tasks", { scroll: false });
  }, [task, openTask, router]);

  if (!id || task || status !== "ready") return null;
  return <p role="status" className="mt-4 rounded-xl bg-well px-4 py-3 text-sm">That to-do isn&apos;t here anymore.</p>;
}

type PageProps = { title: string; shared: boolean; tasks: Task[]; today: string; filter: TaskFilter; status: string; canAdd?: boolean };

function Page({ title, shared, tasks, today, filter, status, canAdd = true }: PageProps) {
  const { nicknamesForMe, me } = usePlanner();
  const open = tasks.filter((task) => !task.completedAt);
  const done = tasks.filter((task) => task.completedAt);
  const name = nicknameOfTheDay(nicknamesForMe, new Date(`${today}T12:00:00`));
  const groups = (
    [
      ["Late", "overdue"],
      ["Today", "today"],
      ["Coming up", "later"],
      ["Whenever", "someday"],
    ] as const
  ).map(([label, state]) => ({ label, items: open.filter((task) => stateOf(task, today) === state) }));

  return (
    <section aria-label={title} className={`p-6 lg:p-10 lg:pt-8 ${shared ? "border-line max-lg:border-t lg:border-l" : ""}`}>
      <h2 className="flex items-center gap-2.5 text-xl font-bold tracking-tight">{title} <SharingMark shared={shared} /></h2>
      {canAdd ? <QuickAdd shared={shared} today={filter === "today" ? today : null} /> : <p className="mt-3 text-ink-soft">Join your accounts in Settings to make lists together.</p>}

      {status === "loading" && <p className="mt-6 text-ink-soft">Loading…</p>}
      {status === "ready" && tasks.length === 0 && canAdd && (
        <p className="mt-6 text-ink-soft">
          {filter === "today" ? (
            <>Nothing left for today. Nice one, {name ? <span className="font-hand">{name}</span> : me.name}.</>
          ) : filter === "done" ? (
            "Nothing ticked off yet."
          ) : shared ? (
            "No pendientes between us. ¿Qué sigue?"
          ) : (
            "Nothing here. Todo tranquilo."
          )}
        </p>
      )}
      {groups.map(({ label, items }) =>
        items.length === 0 ? null : (
          <div key={label} className="mt-6">
            <h3 className={`text-sm font-semibold ${label === "Late" ? "text-accent" : "text-ink-soft"}`}>{label}</h3>
            <ul className="divide-y divide-line">{items.map((task) => <TaskRow key={task.id} task={task} today={today} inLists />)}</ul>
          </div>
        ),
      )}
      {done.length > 0 && (
        <details open={filter === "done"} className="mt-6">
          <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-ink-soft">Done ({done.length})</summary>
          <ul className="divide-y divide-line">{done.map((task) => <TaskRow key={task.id} task={task} today={today} inLists />)}</ul>
        </details>
      )}
    </section>
  );
}

/** Write, press Enter, done. The rest can wait. */
function QuickAdd({ shared, today }: { shared: boolean; today: string | null }) {
  const { addTask, openTask } = useLists();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    const ok = await addTask({ title, shared, dueOn: today, notes: "", priority: "normal", category: "", assignedTo: null, eventId: null, remindAt: null });
    setBusy(false);
    if (ok) setTitle("");
  }

  const label = shared ? "Add something for both" : "Add something for me";
  return (
    <form onSubmit={submit} className="mt-4 flex gap-2">
      <input value={title} onChange={(event) => setTitle(event.target.value)} aria-label={label} placeholder={label} maxLength={200} autoComplete="off" enterKeyHint="done"
        className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-sheet px-3.5 text-base placeholder:text-ink-soft" />
      <button type="button" aria-label="Add with a date and more" title="Add with a date and more"
        onClick={() => {
          openTask({ title, shared, dueOn: today });
          setTitle("");
        }}
        className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-soft hover:bg-well hover:text-accent">
        <SlidersHorizontal size={18} aria-hidden />
      </button>
      <Button disabled={busy || !title.trim()}>Add</Button>
    </form>
  );
}

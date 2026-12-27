"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { demoEvents } from "@/demo/demo-data";
import { EventDetails } from "./event-details";
import { EventForm, type FormTarget } from "./event-form";
import { firstDay, occurrencesBetween, toStored } from "./occurrences";
import { addDaysTo, formatRule, parseRule } from "./recurrence";
import { createMemoryStore, databaseStore } from "./store";
import type { EventException, EventInput, EventRecord, Occurrence } from "./types";

const REFRESH_EVERY = 30_000;

type Window = { from: Date; to: Date };
type Notice = { text: string; undo?: () => void };

type Events = {
  records: EventRecord[];
  status: "loading" | "ready" | "failed";
  /** Loads this range too, if it has not been loaded yet. */
  need: (from: Date, to: Date) => void;
  retry: () => void;
  open: (occurrence: Occurrence) => void;
  create: (start: Date, isAllDay?: boolean) => void;
  move: (occurrence: Occurrence, start: Date, end: Date) => Promise<void>;
};

const EventsContext = createContext<Events | null>(null);

export function useEvents() {
  const value = useContext(EventsContext);
  if (!value) throw new Error("useEvents needs EventsProvider");
  return value;
}

/** Occurrences of a range in the calendars this person has turned on. */
export function useOccurrences(from: Date, to: Date) {
  const { records, need } = useEvents();
  const { hidden } = usePlanner();
  const [start, end] = [from.getTime(), to.getTime()];
  useEffect(() => need(new Date(start), new Date(end)), [need, start, end]);
  return useMemo(
    () => occurrencesBetween(records.filter(({ calendarId }) => !hidden.has(calendarId)), new Date(start), new Date(end)),
    [records, hidden, start, end],
  );
}

const unchanged = { isCancelled: false, title: null, description: null, notes: null, location: null, startsAt: null, endsAt: null };

/** The stored exception of this day, or a blank one to fill in. */
export function exceptionOf({ event, occurrenceOn }: Occurrence): EventException {
  const day = occurrenceOn!;
  return event.exceptions.find((exception) => exception.occurrenceOn === day) ?? { ...unchanged, occurrenceOn: day };
}

export type DeleteScope = "event" | "occurrence" | "following";

export function EventsProvider({ children }: { children: ReactNode }) {
  const { isPreview, me } = usePlanner();
  const [store] = useState(() => (isPreview ? createMemoryStore(demoEvents(new Date()), me.id) : databaseStore));
  const [records, setRecords] = useState<EventRecord[]>([]);
  const [status, setStatus] = useState<Events["status"]>("loading");
  const [viewing, setViewing] = useState<Occurrence | null>(null);
  const [editing, setEditing] = useState<FormTarget | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const loaded = useRef<Window | null>(null);
  // Only the newest answer counts, and none that started before a change.
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!loaded.current) return;
    const request = ++latest.current;
    try {
      const { from, to } = loaded.current;
      const found = await store.list(from, to);
      if (request !== latest.current) return;
      setRecords(found);
      setStatus("ready");
    } catch {
      if (request === latest.current) setStatus((current) => (current === "ready" ? current : "failed"));
    }
  }, [store]);

  const need = useCallback(
    (from: Date, to: Date) => {
      const current = loaded.current;
      if (current && from >= current.from && to <= current.to) return;
      loaded.current = {
        from: current && current.from < from ? current.from : from,
        to: current && current.to > to ? current.to : to,
      };
      void load();
    },
    [load],
  );

  // What the partner adds shows up on its own. Phase 8 makes it instant.
  useEffect(() => {
    if (isPreview) return;
    const refresh = () => document.visibilityState === "visible" && void load();
    const timer = setInterval(refresh, REFRESH_EVERY);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [isPreview, load]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  /** Writes and reloads. The caller decides how to show a failure. */
  const commit = async (write: () => Promise<void>) => {
    latest.current++;
    try {
      await write();
    } finally {
      await load();
    }
  };

  async function changeTimes({ event, ...occurrence }: Occurrence, start: Date, end: Date) {
    const [startsAt, endsAt] = [toStored(start, event.isAllDay), toStored(end, event.isAllDay)];
    if (!occurrence.occurrenceOn) {
      setRecords((all) => all.map((item) => (item.id === event.id ? { ...item, startsAt, endsAt } : item)));
      return commit(() => store.setTimes(event.id, startsAt, endsAt));
    }
    const exception = { ...exceptionOf({ event, ...occurrence }), startsAt, endsAt };
    setRecords((all) =>
      all.map((item) =>
        item.id === event.id
          ? { ...item, exceptions: [...item.exceptions.filter(({ occurrenceOn }) => occurrenceOn !== exception.occurrenceOn), exception] }
          : item,
      ),
    );
    return commit(() => store.saveException(event.id, exception));
  }

  async function move(occurrence: Occurrence, start: Date, end: Date) {
    if (start.getTime() === occurrence.start.getTime() && end.getTime() === occurrence.end.getTime()) return;
    try {
      await changeTimes(occurrence, start, end);
      setNotice({
        text: occurrence.occurrenceOn ? "Moved just this one." : "Moved.",
        undo: () => {
          setNotice(null);
          changeTimes(occurrence, occurrence.start, occurrence.end).catch(() => setNotice({ text: "Couldn't undo that. Try again?" }));
        },
      });
    } catch {
      setNotice({ text: "Couldn't move it, so it's back where it was." });
    }
  }

  async function save(input: EventInput) {
    await commit(() => store.save(input));
    setEditing(null);
    setNotice({ text: input.id ? "Changes saved." : "Listo, it's on the calendar." });
  }

  async function saveException(id: string, exception: EventException) {
    await commit(() => store.saveException(id, exception));
    setEditing(null);
    setNotice({ text: "Changed just this one." });
  }

  async function remove(occurrence: Occurrence, scope: DeleteScope) {
    const { event, occurrenceOn } = occurrence;
    await commit(() => {
      if (scope === "occurrence") return store.saveException(event.id, { ...exceptionOf(occurrence), isCancelled: true });
      if (scope === "following" && occurrenceOn && occurrenceOn !== firstDay(event)) {
        return store.setRule(event.id, formatRule({ ...parseRule(event.rule!), until: addDaysTo(occurrenceOn, -1) }));
      }
      return store.remove(event.id);
    });
    setViewing(null);
    setNotice({ text: "Deleted." });
  }

  const value: Events = {
    records,
    status,
    need,
    retry: () => {
      setStatus("loading");
      void load();
    },
    open: setViewing,
    create: (start, isAllDay = false) => setEditing({ kind: "new", start, isAllDay }),
    move,
  };

  return (
    <EventsContext value={value}>
      {children}
      {viewing && (
        <EventDetails occurrence={viewing} onClose={() => setViewing(null)} onDelete={remove}
          onEdit={(target) => {
            setViewing(null);
            setEditing(target);
          }} />
      )}
      {editing && <EventForm target={editing} onClose={() => setEditing(null)} onSave={save} onSaveException={saveException} />}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-20 flex justify-center px-4 lg:bottom-8">
        {notice && (
          <p className="pointer-events-auto flex min-h-11 items-center gap-4 rounded-xl bg-ink px-4 text-sm font-medium text-sheet">
            {notice.text}
            {notice.undo && (
              <button type="button" onClick={notice.undo} className="min-h-11 font-bold underline underline-offset-4">Undo</button>
            )}
          </p>
        )}
      </div>
    </EventsContext>
  );
}

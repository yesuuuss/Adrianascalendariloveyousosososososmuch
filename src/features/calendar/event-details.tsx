"use client";

import { Bell, Clock, MapPin, NotebookPen, Repeat2, Text, Users, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Dialog } from "@/components/ui/dialog";
import { Button, FormMessage } from "@/components/ui/form";
import { SharingMark } from "@/components/ui/sharing-mark";
import { EventTasks } from "@/features/tasks/event-tasks";
import { longDate } from "@/lib/dates";
import type { FormTarget } from "./event-form";
import type { DeleteScope } from "./events-provider";
import { REMINDERS, timeRange } from "./format";
import { isShared } from "./privacy";
import { describeRule } from "./recurrence";
import type { Occurrence } from "./types";

type Props = {
  occurrence: Occurrence;
  onClose: () => void;
  onEdit: (target: FormTarget) => void;
  onDelete: (occurrence: Occurrence, scope: DeleteScope) => Promise<void>;
};

export function EventDetails({ occurrence, onClose, onEdit, onDelete }: Props) {
  const { me, partner, calendars } = usePlanner();
  const [step, setStep] = useState<"view" | "edit" | "delete">("view");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { event, title, description, notes, location, start } = occurrence;

  const calendar = calendars.find(({ id }) => id === event.calendarId);
  const shared = isShared(event, calendar);
  const nameOf = (id: string) => (id === me.id ? "me" : (partner?.name ?? "someone"));
  const people = [...event.userIds.map(nameOf), ...event.guests].join(", ");
  const reminder = REMINDERS.find(({ minutes }) => minutes === event.minutesBefore)?.label;

  async function remove(scope: DeleteScope) {
    setBusy(true);
    setFailed(false);
    try {
      await onDelete(occurrence, scope);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <dl className="space-y-3">
        <Row icon={Clock} label="When">
          {longDate(start)}<br />{timeRange(occurrence)}
        </Row>
        {event.rule && <Row icon={Repeat2} label="Repeats">{describeRule(event.rule)}</Row>}
        {location && <Row icon={MapPin} label="Where">{location}</Row>}
        {people && <Row icon={Users} label="Who's going">{people}</Row>}
        {reminder && <Row icon={Bell} label="My reminder">{reminder}</Row>}
        {description && <Row icon={Text} label="Description">{description}</Row>}
        {notes && <Row icon={NotebookPen} label="Notes">{notes}</Row>}
      </dl>
      <p className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-4 text-sm text-ink-soft">
        <SharingMark shared={shared} withLabel />
        <span>
          in {calendar ? `${calendar.emoji} ${calendar.name}` : `${partner?.name ?? "your partner"}'s calendar`}
          {event.createdBy !== me.id && `, added by ${nameOf(event.createdBy)}`}
        </span>
      </p>

      {step === "view" && <EventTasks eventId={event.id} shared={shared && partner !== null} onLeave={onClose} />}

      <div className="mt-5 space-y-3">
        {step === "view" && (
          <div className="flex gap-3">
            <Button type="button" onClick={() => (event.rule ? setStep("edit") : onEdit({ kind: "event", event }))}>Edit</Button>
            <Button type="button" variant="quiet" onClick={() => setStep("delete")}>Delete</Button>
          </div>
        )}
        {step === "edit" && (
          <Question text="This one repeats. What do you want to edit?" onBack={() => setStep("view")}>
            <Button type="button" onClick={() => onEdit({ kind: "occurrence", occurrence })}>Just this one</Button>
            <Button type="button" variant="quiet" onClick={() => onEdit({ kind: "event", event })}>All of them</Button>
          </Question>
        )}
        {step === "delete" && (
          <Question
            text={shared && partner && !partner.hasLeft ? `It will disappear for ${partner.name} too. This can't be undone.` : "This can't be undone."}
            onBack={() => setStep("view")}>
            {event.rule ? (
              <>
                <Button type="button" disabled={busy} onClick={() => remove("occurrence")}>Delete just this one</Button>
                <Button type="button" variant="quiet" disabled={busy} onClick={() => remove("following")}>This and the next ones</Button>
                <Button type="button" variant="quiet" disabled={busy} onClick={() => remove("event")}>All of them</Button>
              </>
            ) : (
              <Button type="button" disabled={busy} onClick={() => remove("event")}>Yes, delete it</Button>
            )}
          </Question>
        )}
        <FormMessage error={failed ? "Couldn't delete it. Check your connection and try again." : undefined} />
      </div>
    </Dialog>
  );
}

function Row({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="pt-0.5 text-accent"><Icon size={18} aria-hidden /><span className="sr-only">{label}</span></dt>
      <dd className="min-w-0 flex-1 break-words whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

function Question({ text, onBack, children }: { text: string; onBack: () => void; children: ReactNode }) {
  return (
    <>
      <p className="font-medium">{text}</p>
      <div className="flex flex-wrap gap-3">
        {children}
        <Button type="button" variant="quiet" onClick={onBack}>Back</Button>
      </div>
    </>
  );
}

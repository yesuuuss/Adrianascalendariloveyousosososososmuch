"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Dialog } from "@/components/ui/dialog";
import { Button, Choice, Field, FormMessage, TextArea } from "@/components/ui/form";
import type { PlannerCalendar } from "@/features/account/planner-data";
import { browserSupabase } from "@/lib/supabase/browser";

const COLORS = [
  ["#d4537a", "Rose"],
  ["#e78fb0", "Blush"],
  ["#d9774f", "Clay"],
  ["#d9a521", "Honey"],
  ["#4f9a6b", "Fern"],
  ["#3a9c98", "Lagoon"],
  ["#4ba9cc", "Sky"],
  ["#4a7bc8", "Denim"],
  ["#8b63c4", "Violet"],
  ["#7a7590", "Stone"],
] as const;
const EMOJIS = ["🏡", "🍝", "🎬", "🏋️", "🎶", "🐾", "🩺", "📚", "☕", "🌱"];

export function CalendarForm({ calendar, onClose }: { calendar?: PlannerCalendar; onClose: () => void }) {
  const { me, partner, coupleId } = usePlanner();
  const router = useRouter();
  const [emoji, setEmoji] = useState(calendar?.emoji ?? "🏡");
  const [color, setColor] = useState<string>(calendar?.color ?? COLORS[4][0]);
  const [shared, setShared] = useState(calendar?.shared ?? false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const isMine = !calendar || calendar.ownerId === me.id;
  const partnerName = partner && !partner.hasLeft ? partner.name : null;

  async function run(write: () => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
    setBusy(true);
    setError(undefined);
    const { data, error: failure } = await write();
    if (!failure && data?.length === 1) {
      router.refresh();
      onClose();
      return;
    }
    setBusy(false);
    setError(
      failure?.message.includes("calendar_has_partner_events")
        ? `${partner?.name ?? "Your partner"} has plans in this calendar, maybe some you can't see. They need to move or delete those first. You can always just hide it.`
        : "Couldn't save that. Check your connection and try again.",
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim();
    if (!name || !emoji.trim()) return setError("It needs a name and an emoji.");
    const values = {
      name,
      emoji: emoji.trim(),
      color,
      description: String(form.get("description")),
      ...(isMine && { couple_id: shared ? coupleId : null }),
    };
    const table = browserSupabase().from("calendars");
    void run(() => (calendar ? table.update(values).eq("id", calendar.id).select("id") : table.insert({ ...values, owner_id: me.id }).select("id")));
  }

  if (deleting && calendar) {
    return (
      <Dialog title={`Delete ${calendar.name}?`} onClose={onClose}>
        <p>
          Every plan in it goes too{calendar.shared && partnerName ? `, for you and ${partnerName}` : ""}. This can&apos;t be undone. If you only
          want it out of sight, turn it off in the list instead.
        </p>
        <div className="mt-5 space-y-3">
          <FormMessage error={error} />
          <div className="flex flex-wrap gap-3">
            <Button type="button" disabled={busy} onClick={() => run(() => browserSupabase().from("calendars").delete().eq("id", calendar.id).select("id"))}>Delete calendar and plans</Button>
            <Button type="button" variant="quiet" onClick={() => setDeleting(false)}>Keep it</Button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={calendar ? "Edit calendar" : "New calendar"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <div className="grid grid-cols-[5rem_1fr] gap-3">
          <Field id="emoji" label="Emoji" value={emoji} maxLength={16} autoComplete="off" onChange={(event) => setEmoji(event.target.value)} required />
          <Field id="name" label="Name" defaultValue={calendar?.name} maxLength={60} autoComplete="off" autoFocus={!calendar} required />
        </div>
        <div className="flex flex-wrap gap-1" aria-label="Emoji ideas" role="group">
          {EMOJIS.map((idea) => (
            <button key={idea} type="button" onClick={() => setEmoji(idea)} className="grid size-11 place-items-center rounded-lg text-xl hover:bg-well">{idea}</button>
          ))}
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Color</legend>
          <div className="flex flex-wrap gap-1">
            {COLORS.map(([value, name]) => (
              <label key={value} title={name} className="grid size-11 cursor-pointer place-items-center rounded-full has-checked:ring-2 has-checked:ring-ink has-focus-visible:outline-2 has-focus-visible:outline-accent">
                <input type="radio" name="color" aria-label={name} checked={color === value} onChange={() => setColor(value)} className="sr-only" />
                <span className="size-8 rounded-full" style={{ background: value }} />
              </label>
            ))}
            <input type="color" aria-label="Any other color" title="Any other color" value={color} onChange={(event) => setColor(event.target.value)} className="size-11 cursor-pointer rounded-lg bg-transparent p-1" />
          </div>
        </fieldset>
        <TextArea id="description" label="Description" rows={2} defaultValue={calendar?.description} />
        <fieldset disabled={!isMine || !coupleId}>
          <legend className="mb-1.5 text-sm font-semibold">Who can see it?</legend>
          <div className="flex flex-wrap gap-2">
            <Choice type="radio" name="shared" checked={!shared} onChange={() => setShared(false)}>Only me</Choice>
            <Choice type="radio" name="shared" checked={shared} onChange={() => setShared(true)}>{partnerName ? `${partnerName} and me` : "Both of us"}</Choice>
          </div>
          <p className="mt-2 text-sm text-ink-soft">
            {!coupleId
              ? "Join your accounts in Settings to share calendars."
              : !isMine
                ? `Only ${partner?.name ?? "its owner"} can change this.`
                : shared && calendar && !calendar.shared
                  ? "Every plan in it becomes visible to both, except the ones marked Only me."
                  : "Plans inside follow this unless you choose otherwise."}
          </p>
        </fieldset>
        <FormMessage error={error} />
        <div className="flex flex-wrap gap-3">
          <Button disabled={busy}>{calendar ? "Save" : "Create calendar"}</Button>
          {calendar && <Button type="button" variant="quiet" onClick={() => setDeleting(true)}>Delete</Button>}
        </div>
      </form>
    </Dialog>
  );
}

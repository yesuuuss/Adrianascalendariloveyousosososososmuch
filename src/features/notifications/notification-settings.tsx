"use client";

import { useEffect, useState } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Button, FormMessage } from "@/components/ui/form";
import { browserSupabase } from "@/lib/supabase/browser";
import { sendTestNotification } from "./actions";
import { MUTABLE_KINDS, type NotificationPreferences } from "./kinds";
import { readPushState, turnPushOff, turnPushOn, type PushState } from "./push-client";

const EXPLANATIONS: Record<PushState, string> = {
  "not-connected": "Phone notifications aren't connected yet. They need the app to be published first. Meanwhile, everything shows up in the bell.",
  unsupported: "This browser can't show notifications. Try Chrome, Edge, Firefox or Safari, up to date.",
  "needs-home-screen": "On iPhone and iPad, add this app to your Home Screen first: tap Share, then Add to Home Screen. Open it from there and come back here.",
  blocked: "Notifications are blocked for this app. Allow them in your browser or phone settings, then reload.",
  off: "Get notified on this device, even with the app closed.",
  on: "This device gets notifications, even with the app closed.",
};

export function NotificationSettings() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ error?: string; notice?: string }>({});

  useEffect(() => {
    readPushState().then(setState, () => setState("unsupported"));
  }, []);

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true);
    setResult({});
    try {
      await action();
    } catch {
      setResult({ error: failure });
    }
    setBusy(false);
  }

  if (!state) return <p className="text-ink-soft">Loading…</p>;
  return (
    <div className="space-y-4">
      <p>{EXPLANATIONS[state]}</p>
      {state === "off" && (
        <Button type="button" disabled={busy} onClick={() => run(async () => setState(await turnPushOn()), "Couldn't turn them on. Check your connection and try again.")}>Turn on for this device</Button>
      )}
      {state === "on" && (
        <div className="flex flex-wrap gap-3">
          <Button type="button" disabled={busy}
            onClick={() =>
              run(async () => {
                const { ok } = await sendTestNotification();
                if (!ok) throw new Error();
                setResult({ notice: "Sent. It should arrive in a few seconds." });
              }, "Couldn't send it. The server may be missing its notification keys.")
            }>
            Send me a test
          </Button>
          <Button type="button" variant="quiet" disabled={busy}
            onClick={() =>
              run(async () => {
                await turnPushOff();
                setState("off");
              }, "Couldn't turn them off. Try again.")
            }>
            Turn off for this device
          </Button>
        </div>
      )}
      <FormMessage {...result} />
      <Preferences />
    </div>
  );
}

function Preferences() {
  const { me, notificationPreferences } = usePlanner();
  const [preferences, setPreferences] = useState(notificationPreferences);
  const [failed, setFailed] = useState(false);
  const muted = preferences.muted ?? [];

  async function save(next: NotificationPreferences) {
    const previous = preferences;
    setPreferences(next);
    setFailed(false);
    const { error } = await browserSupabase().from("user_settings").update({ notification_preferences: next }).eq("user_id", me.id);
    if (error) {
      setPreferences(previous);
      setFailed(true);
    }
  }

  return (
    <fieldset>
      <legend className="text-sm font-semibold">What reaches my phone</legend>
      {MUTABLE_KINDS.map(({ kinds, label }) => (
        <Check key={label} label={label} checked={!kinds.every((kind) => muted.includes(kind))}
          onChange={(isOn) => save({ ...preferences, muted: isOn ? muted.filter((kind) => !kinds.includes(kind)) : [...new Set([...muted, ...kinds])] })} />
      ))}
      <div className="mt-3 border-t border-line pt-2">
        <Check label="Show the names of plans and to-dos" checked={preferences.showTitles ?? false} onChange={(showTitles) => save({ ...preferences, showTitles })} />
        <p className="text-sm text-ink-soft">Off by default, because anyone near your phone can read the lock screen. Surprises stay surprises.</p>
      </div>
      {failed && <div className="mt-3"><FormMessage error="Couldn't save that. Check your connection and try again." /></div>}
    </fieldset>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-5 shrink-0 accent-accent" />
      {label}
    </label>
  );
}

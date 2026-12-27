"use client";

import { useActionState, useState } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Dialog } from "@/components/ui/dialog";
import { Button, Field, FormMessage } from "@/components/ui/form";
import { deleteAccount } from "@/features/account/actions";
import type { FormState } from "@/features/account/messages";
import { turnPushOff } from "@/features/notifications/push-client";
import { useVault } from "@/features/vault/vault-provider";

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="quiet" onClick={() => setOpen(true)}>Delete my account…</Button>
      {open && <Confirmation onClose={() => setOpen(false)} />}
    </>
  );
}

function Confirmation({ onClose }: { onClose: () => void }) {
  const { partner } = usePlanner();
  const { lock } = useVault();
  const [state, action, pending] = useActionState<FormState, FormData>(async (previous, form) => {
    await lock();
    await turnPushOff().catch(() => undefined);
    return deleteAccount(previous, form);
  }, {});

  const them = partner?.name;
  // Mirrors app.erase_person in the database.
  const fate: [what: string, happens: string][] = [
    ["Private data", "Erased for good: your private calendars, notes, diary, cycle, settings and private space. Nobody can bring it back."],
    ...(!partner
      ? ([["Shared data", "You haven't joined with anyone, so everything is erased."]] satisfies [string, string][])
      : ([
          ["Shared data", partner.hasLeft ? `${them} already left, so it's kept for 30 days and then erased.` : `Stays with ${them}. Your name stays on what you made.`],
          ["Memories", "Trips, important dates and sticky notes you share stay."],
          ["Love notes", "All of them stay, the ones you wrote and the ones you got."],
          ["Events", "Shared ones stay, also those you shared from a private calendar. Private ones are erased."],
          ["To-dos", "Shared ones stay. Any assigned to you become unassigned. Private ones are erased."],
        ] satisfies [string, string][])),
  ];

  return (
    <Dialog title="Delete your account?" onClose={onClose}>
      <p>This can&apos;t be undone. Here&apos;s what happens to everything:</p>
      <dl className="mt-4 divide-y divide-line rounded-xl bg-well px-4">
        {fate.map(([what, happens]) => (
          <div key={what} className="py-3">
            <dt className="font-semibold">{what}</dt>
            <dd className="text-sm">{happens}</dd>
          </div>
        ))}
      </dl>
      <form action={action} className="mt-5 space-y-4">
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" required className="size-5 shrink-0 accent-accent" />
          I understand what gets erased and what stays
        </label>
        <Field id="password" label="Your password" type="password" autoComplete="current-password" required />
        <FormMessage {...state} />
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending}>{pending ? "Deleting…" : "Delete my account"}</Button>
          <Button type="button" variant="quiet" onClick={onClose}>Keep my account</Button>
        </div>
      </form>
    </Dialog>
  );
}

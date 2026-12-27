"use client";

import { useActionState, useState, useTransition } from "react";
import { Button, Field, FormMessage } from "@/components/ui/form";
import { acceptInvite, createInvite } from "./actions";
import type { FormState } from "./messages";

/** The two ways to connect the accounts: give a code or use one. */
export function Pairing() {
  return (
    <div className="space-y-8">
      <InviteCode />
      <AcceptInvite />
    </div>
  );
}

function InviteCode() {
  const [invite, setInvite] = useState<FormState & { code?: string }>({});
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  function create() {
    setCopied(false);
    startTransition(async () => setInvite(await createInvite()));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(invite.code!);
      setCopied(true);
    } catch {
      setInvite({ ...invite, error: "Couldn't copy it. Select the code and copy it by hand." });
    }
  }

  return (
    <div className="space-y-3">
      <h3 className="font-semibold">Invite your person</h3>
      {invite.code ? (
        <>
          <p className="rounded-xl bg-accent-soft px-4 py-3 text-2xl font-bold tracking-widest select-all">{invite.code}</p>
          <p className="text-sm text-ink-soft">It works once, for 7 days. They type it in after creating their account.</p>
        </>
      ) : (
        <p className="text-sm text-ink-soft">Create a code and send it however you like.</p>
      )}
      <FormMessage error={invite.error} />
      <div className="flex flex-wrap gap-3">
        {invite.code && <Button type="button" onClick={copy}>{copied ? "Copied" : "Copy code"}</Button>}
        <Button type="button" variant={invite.code ? "quiet" : "primary"} onClick={create} disabled={pending}>
          {invite.code ? "Create another" : "Create code"}
        </Button>
      </div>
    </div>
  );
}

function AcceptInvite() {
  const [state, action, pending] = useActionState<FormState, FormData>(acceptInvite, {});
  return (
    <form action={action} className="space-y-3">
      <h3 className="font-semibold">Got a code?</h3>
      <Field id="code" label="Code" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} required />
      <FormMessage {...state} />
      <Button variant="quiet" disabled={pending}>Join accounts</Button>
    </form>
  );
}

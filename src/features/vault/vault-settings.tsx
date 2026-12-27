"use client";

import { Lock, LockOpen } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Button, Field, FormMessage } from "@/components/ui/form";
import { createVault, MIN_PASSPHRASE_LENGTH, WrongSecretError } from "./crypto";
import { useVault } from "./vault-provider";

const SAVE_FAILED = "Couldn't save it. Check your connection and try again.";

/** Reads the form and runs the action, turning failures into a message. */
function useVaultForm(run: (values: Record<string, string>) => Promise<string | void>) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    startTransition(async () => {
      try {
        setError((await run(values)) || undefined);
      } catch (cause) {
        setError(cause instanceof WrongSecretError ? "That doesn't open your private space. Check it and try again." : SAVE_FAILED);
      }
    });
  }
  return { error, pending, onSubmit };
}

function checkNewPassphrase({ passphrase, repeat }: Record<string, string>) {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) return `The passphrase needs at least ${MIN_PASSPHRASE_LENGTH} characters.`;
  if (passphrase !== repeat) return "The two passphrases don't match.";
}

const newPassphraseFields = (
  <>
    <Field id="passphrase" label="New passphrase" type="password" autoComplete="new-password" minLength={MIN_PASSPHRASE_LENGTH} required
      hint={`At least ${MIN_PASSPHRASE_LENGTH} characters. Several words work better than one. Don't reuse your account password.`} />
    <Field id="repeat" label="Repeat it" type="password" autoComplete="new-password" required />
  </>
);

export function VaultSettings() {
  const { status } = useVault();
  if (status === "loading") return <p className="text-ink-soft">Loading…</p>;
  if (status === "failed") return <FormMessage error="Couldn't load your private space. Reload the page." />;
  if (status === "missing") return <CreateVault />;
  return status === "open" ? <OpenVault /> : <LockedVault />;
}

function CreateVault() {
  const { save } = useVault();
  const [draft, setDraft] = useState<Awaited<ReturnType<typeof createVault>>>();
  const { me } = usePlanner();
  const choose = useVaultForm(async (values) => {
    const problem = checkNewPassphrase(values);
    if (problem) return problem;
    setDraft(await createVault(me.id, values.passphrase));
  });
  const confirm = useVaultForm(async () => save(draft!.record, draft!.key));

  if (draft) {
    return (
      <form onSubmit={confirm.onSubmit} className="space-y-4">
        <p className="font-semibold">Save your recovery code</p>
        <p className="rounded-xl bg-accent-soft px-4 py-3 text-lg font-bold tracking-wider break-words select-all">{draft.recoveryCode}</p>
        <p className="text-sm text-ink-soft">
          It&apos;s the only thing that opens your space if you forget the passphrase, and we won&apos;t show it again. Write it down or
          keep it in your password manager. If you lose both, nobody can recover what you wrote.
        </p>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" required className="size-5 accent-accent" />
          I saved it somewhere safe
        </label>
        <FormMessage error={confirm.error} />
        <Button disabled={confirm.pending}>Turn on my private space</Button>
      </form>
    );
  }
  return (
    <form onSubmit={choose.onSubmit} className="space-y-4">
      <p className="text-sm text-ink-soft">
        Your diary, your cycle and the notes you mark as sensitive are encrypted on your device before they&apos;re saved. Neither your
        partner nor whoever runs the database can read them there. You open them with a passphrase only you know.
      </p>
      {newPassphraseFields}
      <FormMessage error={choose.error} />
      <Button disabled={choose.pending}>{choose.pending ? "Getting it ready…" : "Continue"}</Button>
    </form>
  );
}

function LockedVault() {
  const { unlock, replacePassphrase } = useVault();
  const [forgot, setForgot] = useState(false);
  const open = useVaultForm(({ secret, remember }) => unlock({ passphrase: secret }, remember === "on"));
  const recover = useVaultForm(async (values) => {
    const problem = checkNewPassphrase(values);
    if (problem) return problem;
    await replacePassphrase({ recoveryCode: values.recovery }, values.passphrase);
  });

  if (forgot) {
    return (
      <form onSubmit={recover.onSubmit} className="space-y-4">
        <Field id="recovery" label="Recovery code" autoComplete="off" spellCheck={false} required />
        {newPassphraseFields}
        <FormMessage error={recover.error} />
        <div className="flex flex-wrap gap-3">
          <Button disabled={recover.pending}>Change passphrase and open</Button>
          <Button type="button" variant="quiet" onClick={() => setForgot(false)}>Back</Button>
        </div>
      </form>
    );
  }
  return (
    <form onSubmit={open.onSubmit} className="space-y-4">
      <p className="flex items-center gap-2 font-medium"><Lock size={18} aria-hidden /> Locked on this device</p>
      <Field id="secret" label="Passphrase" type="password" autoComplete="off" required />
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" name="remember" className="size-5 accent-accent" />
        Keep it open on this device. Only if nobody else uses it.
      </label>
      <FormMessage error={open.error} />
      <div className="flex flex-wrap gap-3">
        <Button disabled={open.pending}>{open.pending ? "Opening…" : "Open"}</Button>
        <Button type="button" variant="quiet" onClick={() => setForgot(true)}>Forgot my passphrase</Button>
      </div>
    </form>
  );
}

function OpenVault() {
  const { lock, replacePassphrase } = useVault();
  const [mode, setMode] = useState<"idle" | "changing" | "changed">("idle");
  const change = useVaultForm(async (values) => {
    const problem = checkNewPassphrase(values);
    if (problem) return problem;
    await replacePassphrase({ passphrase: values.current }, values.passphrase);
    setMode("changed");
  });

  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2 font-medium"><LockOpen size={18} aria-hidden /> Open on this device</p>
      {mode === "changing" ? (
        <form onSubmit={change.onSubmit} className="space-y-4">
          <Field id="current" label="Current passphrase" type="password" autoComplete="off" required />
          {newPassphraseFields}
          <FormMessage error={change.error} />
          <div className="flex flex-wrap gap-3">
            <Button disabled={change.pending}>Change passphrase</Button>
            <Button type="button" variant="quiet" onClick={() => setMode("idle")}>Cancel</Button>
          </div>
        </form>
      ) : (
        <>
          <FormMessage notice={mode === "changed" ? "Passphrase changed. Your recovery code is still the same." : undefined} />
          <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={lock}>Lock it now</Button>
            <Button type="button" variant="quiet" onClick={() => setMode("changing")}>Change passphrase</Button>
          </div>
        </>
      )}
    </div>
  );
}

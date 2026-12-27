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
      setInvite({ ...invite, error: "No se pudo copiar. Selecciona el código y cópialo a mano." });
    }
  }

  return (
    <div className="space-y-3">
      <h3 className="font-semibold">Invita a tu pareja</h3>
      {invite.code ? (
        <>
          <p className="rounded-xl bg-accent-soft px-4 py-3 text-2xl font-bold tracking-widest select-all">{invite.code}</p>
          <p className="text-sm text-ink-soft">Sirve una sola vez durante 7 días. Tu pareja lo escribe al crear su cuenta.</p>
        </>
      ) : (
        <p className="text-sm text-ink-soft">Crea un código y envíaselo como prefieras.</p>
      )}
      <FormMessage error={invite.error} />
      <div className="flex flex-wrap gap-3">
        {invite.code && <Button type="button" onClick={copy}>{copied ? "Copiado" : "Copiar código"}</Button>}
        <Button type="button" variant={invite.code ? "quiet" : "primary"} onClick={create} disabled={pending}>
          {invite.code ? "Crear otro" : "Crear código"}
        </Button>
      </div>
    </div>
  );
}

function AcceptInvite() {
  const [state, action, pending] = useActionState<FormState, FormData>(acceptInvite, {});
  return (
    <form action={action} className="space-y-3">
      <h3 className="font-semibold">¿Te dieron un código?</h3>
      <Field id="code" label="Código" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} required />
      <FormMessage {...state} />
      <Button variant="quiet" disabled={pending}>Unir cuentas</Button>
    </form>
  );
}

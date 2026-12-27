"use client";

import { Lock, LockOpen } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Button, Field, FormMessage } from "@/components/ui/form";
import { createVault, MIN_PASSPHRASE_LENGTH, WrongSecretError } from "./crypto";
import { useVault } from "./vault-provider";

const SAVE_FAILED = "No se pudo guardar. Revisa tu conexión y vuelve a intentarlo.";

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
        setError(cause instanceof WrongSecretError ? "Eso no abre tu espacio privado. Revísalo e inténtalo otra vez." : SAVE_FAILED);
      }
    });
  }
  return { error, pending, onSubmit };
}

function checkNewPassphrase({ passphrase, repeat }: Record<string, string>) {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) return `La frase necesita al menos ${MIN_PASSPHRASE_LENGTH} caracteres.`;
  if (passphrase !== repeat) return "Las dos frases no son iguales.";
}

const newPassphraseFields = (
  <>
    <Field id="passphrase" label="Frase privada nueva" type="password" autoComplete="new-password" minLength={MIN_PASSPHRASE_LENGTH} required
      hint={`Al menos ${MIN_PASSPHRASE_LENGTH} caracteres. Varias palabras funcionan mejor que una. No uses la contraseña de tu cuenta.`} />
    <Field id="repeat" label="Repite la frase" type="password" autoComplete="new-password" required />
  </>
);

export function VaultSettings() {
  const { status } = useVault();
  if (status === "loading") return <p className="text-ink-soft">Cargando…</p>;
  if (status === "failed") return <FormMessage error="No se pudo cargar tu espacio privado. Recarga la página." />;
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
        <p className="font-semibold">Guarda tu código de recuperación</p>
        <p className="rounded-xl bg-accent-soft px-4 py-3 text-lg font-bold tracking-wider break-words select-all">{draft.recoveryCode}</p>
        <p className="text-sm text-ink-soft">
          Es lo único que abre tu espacio si olvidas la frase, y no lo volveremos a mostrar. Anótalo o guárdalo en tu gestor de
          contraseñas. Si pierdes las dos cosas, nadie puede recuperar lo que escribiste.
        </p>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" required className="size-5 accent-accent" />
          Ya lo guardé en un lugar seguro
        </label>
        <FormMessage error={confirm.error} />
        <Button disabled={confirm.pending}>Activar espacio privado</Button>
      </form>
    );
  }
  return (
    <form onSubmit={choose.onSubmit} className="space-y-4">
      <p className="text-sm text-ink-soft">
        Tu diario, tu calendario menstrual y las notas que marques como sensibles se cifran en tu dispositivo antes de guardarse. Ni tu
        pareja ni quien administra la base de datos los puede leer ahí. Para abrirlos usas una frase que solo tú conoces.
      </p>
      {newPassphraseFields}
      <FormMessage error={choose.error} />
      <Button disabled={choose.pending}>{choose.pending ? "Preparando…" : "Continuar"}</Button>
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
        <Field id="recovery" label="Código de recuperación" autoComplete="off" spellCheck={false} required />
        {newPassphraseFields}
        <FormMessage error={recover.error} />
        <div className="flex flex-wrap gap-3">
          <Button disabled={recover.pending}>Cambiar frase y abrir</Button>
          <Button type="button" variant="quiet" onClick={() => setForgot(false)}>Volver</Button>
        </div>
      </form>
    );
  }
  return (
    <form onSubmit={open.onSubmit} className="space-y-4">
      <p className="flex items-center gap-2 font-medium"><Lock size={18} aria-hidden /> Cerrado en este dispositivo</p>
      <Field id="secret" label="Frase privada" type="password" autoComplete="off" required />
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" name="remember" className="size-5 accent-accent" />
        Mantener abierto en este dispositivo. Úsalo solo si nadie más lo usa.
      </label>
      <FormMessage error={open.error} />
      <div className="flex flex-wrap gap-3">
        <Button disabled={open.pending}>{open.pending ? "Abriendo…" : "Abrir"}</Button>
        <Button type="button" variant="quiet" onClick={() => setForgot(true)}>Olvidé mi frase</Button>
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
      <p className="flex items-center gap-2 font-medium"><LockOpen size={18} aria-hidden /> Abierto en este dispositivo</p>
      {mode === "changing" ? (
        <form onSubmit={change.onSubmit} className="space-y-4">
          <Field id="current" label="Frase privada actual" type="password" autoComplete="off" required />
          {newPassphraseFields}
          <FormMessage error={change.error} />
          <div className="flex flex-wrap gap-3">
            <Button disabled={change.pending}>Cambiar frase</Button>
            <Button type="button" variant="quiet" onClick={() => setMode("idle")}>Cancelar</Button>
          </div>
        </form>
      ) : (
        <>
          <FormMessage notice={mode === "changed" ? "Frase cambiada. Tu código de recuperación sigue siendo el mismo." : undefined} />
          <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={lock}>Cerrar ahora</Button>
            <Button type="button" variant="quiet" onClick={() => setMode("changing")}>Cambiar frase</Button>
          </div>
        </>
      )}
    </div>
  );
}

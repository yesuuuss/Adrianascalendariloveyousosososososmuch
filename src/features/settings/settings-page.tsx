"use client";

import { useActionState, type ReactNode } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Button, FormMessage, TextArea } from "@/components/ui/form";
import { NameForm } from "@/features/account/account-forms";
import { saveNicknames, signOut } from "@/features/account/actions";
import type { FormState } from "@/features/account/messages";
import { Pairing } from "@/features/account/pairing";
import type { ThemePreference } from "@/features/theme/theme";
import { useVault } from "@/features/vault/vault-provider";
import { VaultSettings } from "@/features/vault/vault-settings";

export function SettingsPage() {
  const { isPreview, me, email, partner } = usePlanner();
  return (
    <div className="max-w-3xl p-6 lg:p-10">
      <h1 className="text-3xl font-bold tracking-tight">Ajustes</h1>
      <div className="mt-4 divide-y divide-line">
        <Group title="Apariencia" text="Se guarda en tu cuenta y no cambia la de tu pareja.">
          <ThemeChoice />
        </Group>
        {isPreview ? (
          <p className="py-8 text-ink-soft">Esta es una vista previa con datos inventados. Conecta un proyecto de Supabase para crear cuentas.</p>
        ) : (
          <>
            <Group title="Tu perfil">
              <NameForm name={me.name} submitLabel="Guardar nombre" />
            </Group>
            <Group title="Nosotros" text={partner ? `Compartes esta agenda con ${partner.name}.` : "Une tu cuenta con la de tu pareja."}>
              {partner ? <Nicknames partnerName={partner.name} /> : <Pairing />}
            </Group>
            <Group title="Espacio privado" text="Para lo que nadie más debe leer.">
              <VaultSettings />
            </Group>
            <Group title="Sesión" text={email}>
              <SignOut />
            </Group>
          </>
        )}
      </div>
    </div>
  );
}

function Group({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 py-8 md:grid-cols-[14rem_1fr] md:gap-8">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {text && <p className="mt-1 text-sm break-words text-ink-soft">{text}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "Como el dispositivo" },
  { value: "light", label: "☀️ Claro" },
  { value: "dark", label: "🌙 Oscuro" },
];

function ThemeChoice() {
  const { theme, setTheme } = usePlanner();
  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="sr-only">Tema</legend>
      {THEMES.map(({ value, label }) => (
        <label key={value}
          className="flex min-h-11 cursor-pointer items-center rounded-xl bg-well px-4 text-sm font-medium has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
          <input type="radio" name="theme" value={value} checked={theme === value} onChange={() => setTheme(value)} className="sr-only" />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

function Nicknames({ partnerName }: { partnerName: string }) {
  const { nicknamesForPartner } = usePlanner();
  const [state, action, pending] = useActionState<FormState, FormData>(saveNicknames, {});
  const saved = nicknamesForPartner.join("\n");
  return (
    <form action={action} className="space-y-4">
      <TextArea id="nicknames" key={saved} defaultValue={saved} rows={4} label={`¿Cómo le dices a ${partnerName}?`}
        hint="Uno por línea. Su agenda le saluda cada día con uno distinto." />
      <FormMessage {...state} />
      <Button disabled={pending}>Guardar apodos</Button>
    </form>
  );
}

function SignOut() {
  const { lock } = useVault();
  return (
    <form
      action={async () => {
        await lock();
        await signOut();
      }}>
      <Button variant="quiet">Cerrar sesión</Button>
    </form>
  );
}

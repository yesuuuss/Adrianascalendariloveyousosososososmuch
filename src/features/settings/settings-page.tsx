"use client";

import { useActionState, type ReactNode } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { Button, FormMessage, TextArea } from "@/components/ui/form";
import { NameForm } from "@/features/account/account-forms";
import { saveNicknames, signOut } from "@/features/account/actions";
import type { FormState } from "@/features/account/messages";
import { Pairing } from "@/features/account/pairing";
import { NotificationSettings } from "@/features/notifications/notification-settings";
import { turnPushOff } from "@/features/notifications/push-client";
import type { ThemePreference } from "@/features/theme/theme";
import { useVault } from "@/features/vault/vault-provider";
import { DeleteAccount } from "./delete-account";
import { VaultSettings } from "@/features/vault/vault-settings";

export function SettingsPage() {
  const { isPreview, me, email, partner } = usePlanner();
  return (
    <div className="max-w-3xl p-6 lg:p-10">
      <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
      <div className="mt-4 divide-y divide-line">
        <Group title="Look" text="Saved to your account. It doesn't change your partner's.">
          <ThemeChoice />
        </Group>
        {isPreview ? (
          <p className="py-8 text-ink-soft">This is a preview with made-up content. Connect a Supabase project to create accounts.</p>
        ) : (
          <>
            <Group title="You">
              <NameForm name={me.name} submitLabel="Save name" />
            </Group>
            <Group title="Us" text={!partner ? "Join your account with your partner's." : partner.hasLeft ? `${partner.name} deleted their account.` : `You share this planner with ${partner.name}.`}>
              {!partner ? <Pairing /> : partner.hasLeft ? <p>Everything you two shared is still here.</p> : <Nicknames partnerName={partner.name} />}
            </Group>
            <Group title="Notifications" text="Only what's useful. Nada de spam.">
              <NotificationSettings />
            </Group>
            <Group title="Private space" text="For what nobody else should read. Nadie.">
              <VaultSettings />
            </Group>
            <Group title="Session" text={email}>
              <SignOut />
            </Group>
            <Group title="Delete account" text="Your private things go. What you share stays.">
              <DeleteAccount />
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
  { value: "system", label: "Match my device" },
  { value: "light", label: "☀️ Light" },
  { value: "dark", label: "🌙 Dark" },
];

function ThemeChoice() {
  const { theme, setTheme } = usePlanner();
  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="sr-only">Theme</legend>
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
      <TextArea id="nicknames" key={saved} defaultValue={saved} rows={4} label={`What do you call ${partnerName}?`}
        hint="One per line, in any language. Their planner says hi with a different one each day." />
      <FormMessage {...state} />
      <Button disabled={pending}>Save nicknames</Button>
    </form>
  );
}

function SignOut() {
  const { lock } = useVault();
  return (
    <form
      action={async () => {
        await lock();
        // The next person on this browser must not get my notifications.
        await turnPushOff().catch(() => undefined);
        await signOut();
      }}>
      <Button variant="quiet">Sign out</Button>
    </form>
  );
}

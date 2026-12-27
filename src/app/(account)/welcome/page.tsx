import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccountTitle } from "@/components/ui/account-title";
import { NameForm } from "@/features/account/account-forms";
import { Pairing } from "@/features/account/pairing";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { serverSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Welcome" };

export default function WelcomePage() {
  return (
    <Suspense>
      <Steps />
    </Suspense>
  );
}

async function Steps() {
  if (!isSupabaseConfigured) redirect("/");
  await connection();
  const supabase = await serverSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/sign-in");
  const { data: profiles, error } = await supabase.from("profiles").select("id, display_name");
  if (error) throw new Error(`Could not load the profile: ${error.message}`);

  const mine = profiles.find(({ id }) => id === auth.user!.id);
  if (!mine) {
    return (
      <>
        <AccountTitle title="What's your name?" text="This is how your partner will see you." />
        <NameForm submitLabel="Continue" />
      </>
    );
  }
  if (profiles.length > 1) redirect("/");
  return (
    <>
      <AccountTitle title={`Hola, ${mine.display_name}`} text="Join your account with your partner’s to share calendars, to-dos and notes." />
      <Pairing />
      <p className="mt-8 border-t border-line pt-5 text-sm">
        <Link href="/" className="font-semibold text-accent underline underline-offset-4">Go to my planner</Link>
        <span className="mt-1 block text-ink-soft">You can also join them later, in Settings.</span>
      </p>
    </>
  );
}

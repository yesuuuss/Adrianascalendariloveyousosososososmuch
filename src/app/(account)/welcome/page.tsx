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

export const metadata: Metadata = { title: "Primeros pasos" };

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
        <AccountTitle title="¿Cómo te llamas?" text="Así te verá tu pareja." />
        <NameForm submitLabel="Continuar" />
      </>
    );
  }
  if (profiles.length > 1) redirect("/");
  return (
    <>
      <AccountTitle title={`Hola, ${mine.display_name}`} text="Une tu cuenta con la de tu pareja para compartir calendarios, tareas y notas." />
      <Pairing />
      <p className="mt-8 border-t border-line pt-5 text-sm">
        <Link href="/" className="font-semibold text-accent underline underline-offset-4">Ir a mi agenda</Link>
        <span className="mt-1 block text-ink-soft">También puedes unirlas después, en Ajustes.</span>
      </p>
    </>
  );
}

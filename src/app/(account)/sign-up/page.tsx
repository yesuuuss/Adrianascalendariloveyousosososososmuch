import type { Metadata } from "next";
import { AccountTitle } from "@/components/ui/account-title";
import { SignUpForm } from "@/features/account/account-forms";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function Page() {
  return (
    <>
      <AccountTitle title="Crear cuenta" text="Cada quien crea la suya. Después las unen con un código." />
      <SignUpForm />
    </>
  );
}

import type { Metadata } from "next";
import { AccountTitle } from "@/components/ui/account-title";
import { NewPasswordForm } from "@/features/account/account-forms";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default function Page() {
  return (
    <>
      <AccountTitle title="Nueva contraseña" text="Con ella entrarás a partir de ahora." />
      <NewPasswordForm />
    </>
  );
}

import type { Metadata } from "next";
import { AccountTitle } from "@/components/ui/account-title";
import { ForgotPasswordForm } from "@/features/account/account-forms";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function Page() {
  return (
    <>
      <AccountTitle title="Recuperar contraseña" text="Te enviamos un enlace para elegir una nueva. Tu espacio privado tiene su propia frase y no cambia." />
      <ForgotPasswordForm />
    </>
  );
}

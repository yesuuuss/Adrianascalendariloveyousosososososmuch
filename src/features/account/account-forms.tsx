"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, Field, FormMessage } from "@/components/ui/form";
import { requestPasswordReset, saveName, setNewPassword, signIn, signUp } from "./actions";
import { MIN_PASSWORD_LENGTH, type FormState } from "./messages";

const LINK = "font-semibold text-accent underline underline-offset-4";
const email = <Field id="email" label="Correo" type="email" autoComplete="email" required />;
const newPassword = (
  <Field id="password" label="Contraseña" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required
    hint={`Al menos ${MIN_PASSWORD_LENGTH} caracteres.`} />
);

export function SignInForm({ linkFailed }: { linkFailed: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, {
    error: linkFailed ? "Ese enlace ya se usó o venció. Si acabas de confirmar tu correo, intenta iniciar sesión." : undefined,
  });
  return (
    <form action={action} className="space-y-4">
      {email}
      <Field id="password" label="Contraseña" type="password" autoComplete="current-password" required />
      <FormMessage {...state} />
      <Button disabled={pending} className="w-full">Iniciar sesión</Button>
      <p className="flex flex-wrap justify-between gap-3 pt-2 text-sm">
        <Link href="/sign-up" className={LINK}>Crear una cuenta</Link>
        <Link href="/forgot-password" className={LINK}>Olvidé mi contraseña</Link>
      </p>
    </form>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signUp, {});
  return (
    <form action={action} className="space-y-4">
      {email}
      {newPassword}
      <FormMessage {...state} />
      <Button disabled={pending} className="w-full">Crear cuenta</Button>
      <p className="pt-2 text-sm">¿Ya tienes cuenta? <Link href="/sign-in" className={LINK}>Inicia sesión</Link></p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestPasswordReset, {});
  return (
    <form action={action} className="space-y-4">
      {email}
      <FormMessage {...state} />
      <Button disabled={pending} className="w-full">Enviar enlace</Button>
      <p className="pt-2 text-sm"><Link href="/sign-in" className={LINK}>Volver a iniciar sesión</Link></p>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(setNewPassword, {});
  return (
    <form action={action} className="space-y-4">
      {newPassword}
      <FormMessage {...state} />
      <Button disabled={pending} className="w-full">Guardar contraseña</Button>
    </form>
  );
}

export function NameForm({ name = "", submitLabel }: { name?: string; submitLabel: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveName, {});
  return (
    <form action={action} className="space-y-4">
      <Field id="name" label="Tu nombre" autoComplete="given-name" maxLength={60} defaultValue={name} key={name} required />
      <FormMessage {...state} />
      <Button disabled={pending}>{submitLabel}</Button>
    </form>
  );
}

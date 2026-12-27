"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, Field, FormMessage } from "@/components/ui/form";
import { requestPasswordReset, saveName, setNewPassword, signIn, signUp } from "./actions";
import { MIN_PASSWORD_LENGTH, type FormState } from "./messages";

const LINK = "font-semibold text-accent underline underline-offset-4";
const email = <Field id="email" label="Email" type="email" autoComplete="email" required />;
const newPassword = (
  <Field id="password" label="Password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required
    hint={`At least ${MIN_PASSWORD_LENGTH} characters.`} />
);

export function SignInForm({ linkFailed, next }: { linkFailed: boolean; next?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, {
    error: linkFailed ? "That link was already used or expired. If you just confirmed your email, try signing in." : undefined,
  });
  return (
    <form action={action} className="space-y-4">
      {email}
      {next && <input type="hidden" name="next" value={next} />}
      <Field id="password" label="Password" type="password" autoComplete="current-password" required />
      <FormMessage {...state} />
      <Button disabled={pending} className="w-full">Sign in</Button>
      <p className="flex flex-wrap justify-between gap-3 pt-2 text-sm">
        <Link href="/sign-up" className={LINK}>Create an account</Link>
        <Link href="/forgot-password" className={LINK}>Forgot my password</Link>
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
      <Button disabled={pending} className="w-full">Create account</Button>
      <p className="pt-2 text-sm">Already have one? <Link href="/sign-in" className={LINK}>Sign in</Link></p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestPasswordReset, {});
  return (
    <form action={action} className="space-y-4">
      {email}
      <FormMessage {...state} />
      <Button disabled={pending} className="w-full">Send link</Button>
      <p className="pt-2 text-sm"><Link href="/sign-in" className={LINK}>Back to sign in</Link></p>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(setNewPassword, {});
  return (
    <form action={action} className="space-y-4">
      {newPassword}
      <FormMessage {...state} />
      <Button disabled={pending} className="w-full">Save password</Button>
    </form>
  );
}

export function NameForm({ name = "", submitLabel }: { name?: string; submitLabel: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveName, {});
  return (
    <form action={action} className="space-y-4">
      <Field id="name" label="Your name" autoComplete="given-name" maxLength={60} defaultValue={name} key={name} required />
      <FormMessage {...state} />
      <Button disabled={pending}>{submitLabel}</Button>
    </form>
  );
}

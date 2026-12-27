"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { serverSupabase } from "@/lib/supabase/server";
import { messageFor, MIN_PASSWORD_LENGTH, type FormState } from "./messages";
import { MAX_NICKNAME_LENGTH, MAX_NICKNAMES, parseNicknames } from "./nicknames";

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
/** Passwords are used exactly as typed, spaces included. */
const secret = (form: FormData, name: string) => String(form.get(name) ?? "");

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await serverSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email: text(form, "email"), password: secret(form, "password") });
  if (error) return { error: messageFor(error) };
  redirect("/");
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const password = secret(form, "password");
  if (password.length < MIN_PASSWORD_LENGTH) return { error: `La contraseña necesita al menos ${MIN_PASSWORD_LENGTH} caracteres.` };
  const supabase = await serverSupabase();
  const { data, error } = await supabase.auth.signUp({ email: text(form, "email"), password });
  if (error) return { error: messageFor(error) };
  if (!data.session) return { notice: "Te enviamos un correo. Abre el enlace para terminar." };
  redirect("/welcome");
}

export async function signOut() {
  const supabase = await serverSupabase();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/sign-in");
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await serverSupabase();
  const { error } = await supabase.auth.resetPasswordForEmail(text(form, "email"));
  if (error) return { error: messageFor(error) };
  // Same answer whether or not the account exists.
  return { notice: "Si hay una cuenta con ese correo, te llegará un enlace." };
}

export async function setNewPassword(_: FormState, form: FormData): Promise<FormState> {
  const password = secret(form, "password");
  if (password.length < MIN_PASSWORD_LENGTH) return { error: `La contraseña necesita al menos ${MIN_PASSWORD_LENGTH} caracteres.` };
  const supabase = await serverSupabase();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: messageFor(error) };
  redirect("/");
}

export async function saveName(_: FormState, form: FormData): Promise<FormState> {
  const name = text(form, "name");
  if (!name || name.length > 60) return { error: "Escribe un nombre de hasta 60 caracteres." };
  const supabase = await serverSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/sign-in");

  const { data: updated, error } = await supabase.from("profiles").update({ display_name: name }).eq("id", data.user.id).select("id");
  if (error) return { error: messageFor(error) };
  if (updated.length === 0) {
    const created = await supabase.from("profiles").insert({ id: data.user.id, display_name: name });
    if (created.error) return { error: messageFor(created.error) };
  }
  revalidatePath("/", "layout");
  return { notice: "Nombre guardado." };
}

export async function saveNicknames(_: FormState, form: FormData): Promise<FormState> {
  const nicknames = parseNicknames(text(form, "nicknames"));
  if (nicknames.length > MAX_NICKNAMES || nicknames.some((name) => name.length > MAX_NICKNAME_LENGTH)) {
    return { error: `Pueden ser hasta ${MAX_NICKNAMES}, de ${MAX_NICKNAME_LENGTH} caracteres cada uno.` };
  }
  const supabase = await serverSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/sign-in");
  const { error } = await supabase.from("profiles").update({ partner_nicknames: nicknames }).eq("id", data.user.id);
  if (error) return { error: messageFor(error) };
  revalidatePath("/", "layout");
  return { notice: "Apodos guardados." };
}

export async function createInvite(): Promise<FormState & { code?: string }> {
  const supabase = await serverSupabase();
  const { data, error } = await supabase.rpc("create_couple_invite");
  if (error) return { error: messageFor(error) };
  // No revalidation: it would replace the page before the code can be read.
  return { code: data as string };
}

export async function acceptInvite(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await serverSupabase();
  const { error } = await supabase.rpc("accept_couple_invite", { code: text(form, "code") });
  if (error) return { error: messageFor(error) };
  revalidatePath("/", "layout");
  redirect("/");
}

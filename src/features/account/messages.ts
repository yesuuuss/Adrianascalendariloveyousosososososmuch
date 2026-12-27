export type FormState = { error?: string; notice?: string };

export const MIN_PASSWORD_LENGTH = 10;

const MESSAGES: Record<string, string> = {
  invalid_credentials: "El correo o la contraseña no coinciden.",
  email_not_confirmed: "Primero confirma tu correo con el enlace que te enviamos.",
  user_already_exists: "Ya hay una cuenta con ese correo. Inicia sesión.",
  email_exists: "Ya hay una cuenta con ese correo. Inicia sesión.",
  signup_disabled: "Esta agenda ya no acepta cuentas nuevas.",
  weak_password: "Esa contraseña es fácil de adivinar. Prueba con una más larga.",
  same_password: "Esa ya es tu contraseña. Elige una distinta.",
  over_email_send_rate_limit: "Ya enviamos varios correos. Espera unos minutos y vuelve a intentarlo.",
  over_request_rate_limit: "Hubo demasiados intentos. Espera unos minutos y vuelve a intentarlo.",
  invite_invalid: "Ese código no existe, ya se usó o venció. Pide uno nuevo.",
  invite_own: "Ese es tu propio código. Compártelo con tu pareja.",
  already_paired: "Tu cuenta ya está unida a otra.",
};

/**
 * Supabase Auth sends a code. Our database functions send it as the message,
 * which some Supabase versions prefix, so only the ending is compared.
 */
export function messageFor(error: { code?: string; message: string }) {
  const known = Object.keys(MESSAGES).find((key) => error.code === key || error.message.endsWith(key));
  return known ? MESSAGES[known] : "No se pudo completar. Revisa tu conexión y vuelve a intentarlo.";
}

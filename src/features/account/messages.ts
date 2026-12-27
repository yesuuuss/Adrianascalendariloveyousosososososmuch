export type FormState = { error?: string; notice?: string };

export const MIN_PASSWORD_LENGTH = 10;

const MESSAGES: Record<string, string> = {
  invalid_credentials: "That email and password don't match.",
  email_not_confirmed: "Confirm your email first, with the link we sent you.",
  user_already_exists: "There's already an account with that email. Sign in instead.",
  email_exists: "There's already an account with that email. Sign in instead.",
  signup_disabled: "This planner isn't taking new accounts.",
  weak_password: "That password is easy to guess. Try a longer one.",
  same_password: "That's already your password. Choose a different one.",
  over_email_send_rate_limit: "We've sent several emails already. Wait a few minutes and try again.",
  over_request_rate_limit: "Too many tries. Wait a few minutes and try again.",
  invite_invalid: "That code doesn't exist, was already used or expired. Ask for a new one.",
  invite_own: "That's your own code. Send it to your partner.",
  already_paired: "Your account is already joined to another one.",
};

/**
 * Supabase Auth sends a code. Our database functions send it as the message,
 * which some Supabase versions prefix, so only the ending is compared.
 */
export function messageFor(error: { code?: string; message: string }) {
  const known = Object.keys(MESSAGES).find((key) => error.code === key || error.message.endsWith(key));
  return known ? MESSAGES[known] : "That didn't work. Check your connection and try again.";
}

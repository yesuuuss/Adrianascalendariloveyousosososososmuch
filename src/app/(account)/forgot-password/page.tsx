import type { Metadata } from "next";
import { AccountTitle } from "@/components/ui/account-title";
import { ForgotPasswordForm } from "@/features/account/account-forms";

export const metadata: Metadata = { title: "Reset your password" };

export default function Page() {
  return (
    <>
      <AccountTitle title="Reset your password" text="We'll email you a link to choose a new one. Your private space has its own passphrase, and that stays the same." />
      <ForgotPasswordForm />
    </>
  );
}

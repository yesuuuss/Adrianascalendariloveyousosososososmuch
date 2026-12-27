import type { Metadata } from "next";
import { AccountTitle } from "@/components/ui/account-title";
import { NewPasswordForm } from "@/features/account/account-forms";

export const metadata: Metadata = { title: "New password" };

export default function Page() {
  return (
    <>
      <AccountTitle title="New password" text="You'll sign in with this one from now on." />
      <NewPasswordForm />
    </>
  );
}

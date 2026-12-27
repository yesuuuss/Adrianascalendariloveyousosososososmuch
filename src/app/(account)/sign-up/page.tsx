import type { Metadata } from "next";
import { AccountTitle } from "@/components/ui/account-title";
import { SignUpForm } from "@/features/account/account-forms";

export const metadata: Metadata = { title: "Create your account" };

export default function Page() {
  return (
    <>
      <AccountTitle title="Create your account" text="One each. You join them after, with a code." />
      <SignUpForm />
    </>
  );
}

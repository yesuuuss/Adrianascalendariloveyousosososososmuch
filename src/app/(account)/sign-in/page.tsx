import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountTitle } from "@/components/ui/account-title";
import { SignInForm } from "@/features/account/account-forms";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <>
      <AccountTitle title="Hey, qué bueno verte" />
      <Suspense>
        <Form searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  const { link, account, next } = await searchParams;
  return (
    <>
      {account === "deleted" && <p role="status" className="mb-4 rounded-xl bg-well px-3.5 py-2.5 text-sm">Your account was deleted. Cuídate mucho.</p>}
      <SignInForm linkFailed={link === "invalid"} next={typeof next === "string" ? next : undefined} />
    </>
  );
}

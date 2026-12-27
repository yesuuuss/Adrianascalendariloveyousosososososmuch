import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountTitle } from "@/components/ui/account-title";
import { SignInForm } from "@/features/account/account-forms";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <>
      <AccountTitle title="Qué bueno verte" />
      <Suspense>
        <Form searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  return <SignInForm linkFailed={(await searchParams).link === "invalid"} />;
}

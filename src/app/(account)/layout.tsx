import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/app-config";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <p className="px-2 pb-4 text-lg font-bold tracking-tight">{APP_NAME}</p>
      <main className="rounded-2xl bg-sheet p-6 sm:p-8">{children}</main>
    </div>
  );
}

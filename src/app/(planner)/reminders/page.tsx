import type { Metadata } from "next";
import { Suspense } from "react";
import { RemindersPage } from "@/features/reminders/reminders-page";

export const metadata: Metadata = { title: "Reminders" };

export default function Page() {
  return (
    <Suspense>
      <RemindersPage />
    </Suspense>
  );
}

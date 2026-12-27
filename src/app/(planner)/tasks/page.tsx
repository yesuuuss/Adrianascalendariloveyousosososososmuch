import type { Metadata } from "next";
import { Suspense } from "react";
import { TasksPage } from "@/features/tasks/tasks-page";

export const metadata: Metadata = { title: "To-dos" };

export default function Page() {
  return (
    <Suspense>
      <TasksPage />
    </Suspense>
  );
}

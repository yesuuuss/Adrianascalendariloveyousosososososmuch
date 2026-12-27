import { Suspense, type ReactNode } from "react";
import { CalendarFilterProvider } from "@/components/shell/calendar-filter";
import { BottomBar, Sidebar, TopBar } from "@/components/shell/navigation";

export default function PlannerLayout({ children }: { children: ReactNode }) {
  return (
    <CalendarFilterProvider>
      <div className="lg:flex">
        <Suspense>
          <Sidebar />
        </Suspense>
        <div className="min-w-0 flex-1 lg:py-4 lg:pr-4">
          <TopBar />
          <main className="min-h-[calc(100dvh-3.75rem)] rounded-t-3xl bg-sheet pb-24 lg:min-h-[calc(100dvh-2rem)] lg:rounded-2xl lg:pb-0">
            {children}
          </main>
        </div>
        <Suspense>
          <BottomBar />
        </Suspense>
      </div>
    </CalendarFilterProvider>
  );
}

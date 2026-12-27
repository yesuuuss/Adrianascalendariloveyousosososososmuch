import { Suspense, type ReactNode } from "react";
import { BottomBar, Sidebar, TopBar } from "@/components/shell/navigation";
import { PlannerProvider } from "@/components/shell/planner-provider";
import { loadPlanner } from "@/features/account/load-planner";
import { EventsProvider } from "@/features/calendar/events-provider";
import { NotificationsProvider } from "@/features/notifications/notifications-provider";
import { ListDialogs, ListsProvider } from "@/features/tasks/lists-provider";
import { VaultProvider } from "@/features/vault/vault-provider";

const SHEET = "min-h-[calc(100dvh-3.75rem)] rounded-t-3xl bg-sheet pb-24 lg:min-h-[calc(100dvh-2rem)] lg:rounded-2xl lg:pb-0";

export default function PlannerLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<EmptyPlanner />}>
      <Planner>{children}</Planner>
    </Suspense>
  );
}

async function Planner({ children }: { children: ReactNode }) {
  return (
    <PlannerProvider data={await loadPlanner()}>
      <VaultProvider>
        <ListsProvider>
          <EventsProvider>
            <ListDialogs />
            <NotificationsProvider>
            <div className="lg:flex">
              <Sidebar />
              <div className="min-w-0 flex-1 lg:py-4 lg:pr-4">
                <TopBar />
                <main className={SHEET}>{children}</main>
              </div>
              <BottomBar />
            </div>
            </NotificationsProvider>
          </EventsProvider>
        </ListsProvider>
      </VaultProvider>
    </PlannerProvider>
  );
}

/** The blank sheet, in the same place as the real one, while data loads. */
function EmptyPlanner() {
  return (
    <div className="pt-15 lg:py-4 lg:pr-4 lg:pl-60" aria-busy>
      <div className={SHEET} />
    </div>
  );
}

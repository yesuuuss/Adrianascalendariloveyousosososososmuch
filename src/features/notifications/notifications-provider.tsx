"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { browserSupabase } from "@/lib/supabase/browser";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import type { NotificationKind } from "./kinds";
import { messageFor, type NotificationMessage } from "./message";
import { keepPushCurrent } from "./push-client";

type Row = {
  id: string;
  kind: NotificationKind;
  actor_id: string | null;
  subject_id: string | null;
  occurrence_on: string | null;
  amount: number | null;
  created_at: string;
  read_at: string | null;
  subject_title: string | null;
};
export type BellItem = NotificationMessage & { id: string; createdAt: Date; isRead: boolean };

type Notifications = { items: BellItem[]; markRead: (ids: string[]) => void };
const NotificationsContext = createContext<Notifications | null>(null);

export function useNotifications() {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error("useNotifications needs NotificationsProvider");
  return value;
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { isPreview, partner } = usePlanner();
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);

  const load = useCallback(async () => {
    const { data } = await browserSupabase()
      .from("my_notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30)
      .overrideTypes<Row[], { merge: false }>();
    // On failure the last list stays; the next refresh tries again.
    if (data) setRows(data);
  }, []);

  useEffect(() => {
    if (isPreview) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the state is set after the request, not during the effect
    void load();
    keepPushCurrent().catch(() => undefined);
  }, [isPreview, load]);
  useLiveRefresh(!isPreview, load);

  // A tapped notification asks the open window to go to its page.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const open = ({ data, ports }: MessageEvent) => {
      if (data?.type !== "open" || typeof data.url !== "string" || !data.url.startsWith("/") || data.url.startsWith("//")) return;
      ports[0]?.postMessage("opening");
      router.push(data.url);
      if (!isPreview) void load();
    };
    navigator.serviceWorker.addEventListener("message", open);
    return () => navigator.serviceWorker.removeEventListener("message", open);
  }, [router, load, isPreview]);

  const items = rows.map((row): BellItem => ({
    ...messageFor({
      id: row.id,
      kind: row.kind,
      actorName: row.actor_id === partner?.id ? partner?.name ?? null : null,
      subjectId: row.subject_id,
      subjectTitle: row.subject_title,
      occurrenceOn: row.occurrence_on,
      amount: row.amount,
    }),
    id: row.id,
    createdAt: new Date(row.created_at),
    isRead: row.read_at !== null,
  }));

  async function markRead(ids: string[]) {
    if (ids.length === 0) return;
    const readAt = new Date().toISOString();
    setRows((all) => all.map((row) => (ids.includes(row.id) ? { ...row, read_at: readAt } : row)));
    const { error } = await browserSupabase().from("notifications").update({ read_at: readAt }).in("id", ids);
    if (error) void load();
  }

  return <NotificationsContext value={{ items, markRead }}>{children}</NotificationsContext>;
}

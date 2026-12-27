"use client";

import { Lock } from "lucide-react";
import type { CSSProperties } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { SharingMark } from "@/components/ui/sharing-mark";
import { isShared } from "./privacy";
import type { EventRecord } from "./types";

/**
 * Shared plans are filled with their color. Private ones are just an outline,
 * so the difference shows at a glance and not only in the small mark.
 */
export function useEventLook() {
  const { calendars } = usePlanner();
  return (event: EventRecord) => {
    const calendar = calendars.find(({ id }) => id === event.calendarId);
    const color = calendar?.color ?? "var(--accent)";
    const shared = isShared(event, calendar);
    const style: CSSProperties = shared
      ? { background: `color-mix(in oklab, ${color} 24%, var(--sheet))`, borderColor: "transparent" }
      : { background: "var(--sheet)", borderColor: `color-mix(in oklab, ${color} 65%, var(--sheet))`, borderStyle: "dashed" };
    return { calendar, color, shared, style };
  };
}

export function PrivacyMark({ shared }: { shared: boolean }) {
  if (shared) return <SharingMark shared />;
  return (
    <span className="shrink-0 text-ink-soft" title="Only you">
      <Lock size={13} aria-hidden />
      <span className="sr-only">Only you</span>
    </span>
  );
}

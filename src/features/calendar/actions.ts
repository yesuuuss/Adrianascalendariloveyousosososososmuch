"use server";

import { serverSupabase } from "@/lib/supabase/server";
import type { EventInput } from "./types";

/**
 * Runs as the signed-in person, so the database checks every permission.
 * Returns whether it worked: errors thrown here lose their message on the way.
 */
export async function saveEvent(input: EventInput): Promise<{ ok: boolean }> {
  const supabase = await serverSupabase();
  const { error } = await supabase.rpc("save_event", {
    p_event: {
      id: input.id ?? null,
      calendar_id: input.calendarId,
      title: input.title,
      description: input.description,
      notes: input.notes,
      location: input.location,
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      is_all_day: input.isAllDay,
      time_zone: input.timeZone,
      recurrence_rule: input.rule,
      visibility: input.visibility,
    },
    p_user_ids: input.userIds,
    p_guests: input.guests,
    p_minutes_before: input.minutesBefore,
  });
  return { ok: !error };
}

import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { demoPlannerData } from "@/demo/demo-data";
import type { NotificationPreferences } from "@/features/notifications/kinds";
import type { ThemePreference } from "@/features/theme/theme";
import { TIME_ZONE } from "@/lib/app-config";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { serverSupabase } from "@/lib/supabase/server";
import { sortCalendars, type PlannerData } from "./planner-data";

type ProfileRow = { id: string; display_name: string; partner_nicknames: string[]; deleted_at: string | null };
type SettingsRow = { theme: ThemePreference; time_zone: string; notification_preferences: NotificationPreferences };
type CalendarRow = {
  id: string;
  owner_id: string;
  couple_id: string | null;
  preset: string | null;
  name: string;
  emoji: string;
  color: string;
  description: string;
};

export const loadPlanner = cache(async (): Promise<PlannerData> => {
  if (!isSupabaseConfigured) return demoPlannerData;
  await connection();

  const supabase = await serverSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/sign-in");
  const myId = auth.user.id;

  // Row level security limits every one of these to what this person may see.
  const [profiles, settings, calendars, visibility, membership] = await Promise.all([
    supabase.from("profiles").select("id, display_name, partner_nicknames, deleted_at").overrideTypes<ProfileRow[], { merge: false }>(),
    supabase.from("user_settings").select("theme, time_zone, notification_preferences").maybeSingle<SettingsRow>(),
    supabase.from("calendars").select("id, owner_id, couple_id, preset, name, emoji, color, description").overrideTypes<CalendarRow[], { merge: false }>(),
    supabase.from("calendar_visibility").select("calendar_id").eq("is_visible", false).overrideTypes<{ calendar_id: string }[], { merge: false }>(),
    supabase.from("couple_members").select("couple_id").eq("user_id", myId).maybeSingle<{ couple_id: string }>(),
  ]);
  const error = profiles.error ?? settings.error ?? calendars.error ?? visibility.error ?? membership.error;
  if (error) throw new Error(`Could not load the planner: ${error.message}`);

  const mine = profiles.data?.find(({ id }) => id === myId);
  if (!mine) redirect("/welcome");
  const partner = profiles.data?.find(({ id }) => id !== myId);

  return {
    isPreview: false,
    email: auth.user.email ?? "",
    me: { id: mine.id, name: mine.display_name },
    partner: partner ? { id: partner.id, name: partner.display_name, hasLeft: partner.deleted_at !== null } : null,
    coupleId: membership.data?.couple_id ?? null,
    nicknamesForMe: partner?.partner_nicknames ?? [],
    nicknamesForPartner: mine.partner_nicknames,
    theme: settings.data?.theme ?? "system",
    timeZone: settings.data?.time_zone ?? TIME_ZONE,
    notificationPreferences: settings.data?.notification_preferences ?? {},
    calendars: sortCalendars(
      (calendars.data ?? []).map(({ couple_id, owner_id, ...calendar }) => ({ ...calendar, ownerId: owner_id, shared: couple_id !== null })),
    ),
    hiddenCalendarIds: (visibility.data ?? []).map((row) => row.calendar_id),
  };
});

"use server";

import { serverSupabase } from "@/lib/supabase/server";
import { runNotificationJob } from "./run-job";
import { vapidKeys } from "./web-push";

/** Runs as the signed-in person: a device can only be linked to oneself. */
export async function savePushSubscription({ endpoint, p256dh, auth }: { endpoint: string; p256dh: string; auth: string }): Promise<{ ok: boolean }> {
  const supabase = await serverSupabase();
  const { error } = await supabase.rpc("save_push_subscription", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth });
  return { ok: !error };
}

/** A real push through the whole path, not a local imitation. */
export async function sendTestNotification(): Promise<{ ok: boolean }> {
  const supabase = await serverSupabase();
  const { error } = await supabase.rpc("send_test_notification");
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (error || !secretKey || !vapidKeys()) return { ok: false };
  try {
    await runNotificationJob(secretKey);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/lib/supabase/config";
import { findDue, type DueSources } from "./due";
import type { NotificationKind } from "./kinds";
import { pushPayload } from "./message";
import { sendPush, vapidKeys } from "./web-push";

type ClaimedPush = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  notification_id: string;
  kind: NotificationKind;
  actor_name: string | null;
  subject_id: string | null;
  occurrence_on: string | null;
  amount: number | null;
  subject_title: string | null;
};

/** Skips every permission, so it only ever calls the job_ functions. */
function jobClient(secretKey: string) {
  const client = createClient(supabaseConfig().url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return async function call<T>(name: `job_${string}`, args: object = {}) {
    const { data, error } = await client.rpc(name, args);
    if (error) throw new Error(`${name}: ${error.message}`);
    return data as T;
  };
}

/** Safe to run at any time, twice, or late: the database removes repeats. */
export async function runNotificationJob(secretKey: string, now = new Date()) {
  const call = jobClient(secretKey);
  const due = findDue(await call<DueSources>("job_due_sources"), now);
  const created =
    (due.length > 0 ? await call<number>("job_add_notifications", { p_rows: due }) : 0) +
    (await call<number>("job_add_task_notifications", { p_now: now.toISOString() }));

  const vapid = vapidKeys();
  const outcomes = { sent: 0, gone: 0, retry: 0 };
  // Without keys nothing is claimed, so nothing is reported as sent.
  if (vapid) {
    const pushes = (await call<ClaimedPush[] | null>("job_claim_pushes")) ?? [];
    await Promise.all(
      pushes.map(async (push) => {
        const payload = pushPayload({
          id: push.notification_id,
          kind: push.kind,
          actorName: push.actor_name,
          subjectId: push.subject_id,
          subjectTitle: push.subject_title,
          occurrenceOn: push.occurrence_on,
          amount: push.amount,
        });
        const outcome = await sendPush(push, payload, vapid);
        outcomes[outcome]++;
        await call("job_finish_push", { p_id: push.id, p_outcome: outcome });
      }),
    );
  }
  await call("job_cleanup");
  return { created, push: vapid ? outcomes : "not configured" };
}

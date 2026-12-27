import { createHash, timingSafeEqual } from "node:crypto";
import { runNotificationJob } from "@/features/notifications/run-job";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const digest = (text: string) => createHash("sha256").update(text).digest();

/**
 * Called every minute by the database (supabase/cloud/schedule-jobs.sql) or,
 * on a computer, by `npm run jobs`.
 */
export async function POST(request: Request) {
  const { JOBS_SECRET: expected, SUPABASE_SECRET_KEY: secretKey } = process.env;
  if (!isSupabaseConfigured || !expected || !secretKey) return Response.json({ error: "Jobs are not configured" }, { status: 503 });
  const given = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(given), digest(`Bearer ${expected}`))) return Response.json({ error: "Not allowed" }, { status: 401 });

  try {
    return Response.json(await runNotificationJob(secretKey));
  } catch (error) {
    console.error("Notification job failed:", error);
    return Response.json({ error: "The job failed. See the server log." }, { status: 500 });
  }
}

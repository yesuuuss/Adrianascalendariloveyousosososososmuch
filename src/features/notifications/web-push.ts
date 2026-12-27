import "server-only";
import * as webpush from "web-push";

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushOutcome = "sent" | "gone" | "retry";
type VapidKeys = { subject: string; publicKey: string; privateKey: string };

/**
 * The push services of the browsers. The endpoint comes from the browser, so
 * without this list anyone could make the server call any address.
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];

export function isPushService(endpoint: string) {
  try {
    const { protocol, hostname, port } = new URL(endpoint);
    return protocol === "https:" && port === "" && PUSH_HOSTS.some((host) => host.test(hostname));
  } catch {
    return false;
  }
}

/** Null until the keys exist: see docs/SETUP.md. */
export function vapidKeys(): VapidKeys | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

/** Encrypted for that one device: the push service cannot read it. */
export async function sendPush({ endpoint, p256dh, auth }: PushTarget, payload: object, vapidDetails: VapidKeys, send: typeof fetch = fetch): Promise<PushOutcome> {
  if (!isPushService(endpoint)) return "gone";
  try {
    const request = await webpush.generateRequestDetails({ endpoint, keys: { p256dh, auth } }, JSON.stringify(payload), { vapidDetails, TTL: 3600, urgency: "high" });
    const response = await send(request.endpoint, {
      method: request.method,
      headers: request.headers as Record<string, string>,
      body: request.body && new Uint8Array(request.body),
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return "sent";
    // The person removed the permission or the browser.
    return response.status === 404 || response.status === 410 ? "gone" : "retry";
  } catch {
    return "retry";
  }
}

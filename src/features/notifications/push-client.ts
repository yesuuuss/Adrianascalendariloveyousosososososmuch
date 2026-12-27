"use client";

import { browserSupabase } from "@/lib/supabase/browser";
import { savePushSubscription } from "./actions";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

export type PushState =
  /** The app has no push keys yet: it needs to be published first. */
  | "not-connected"
  | "unsupported"
  /** iPhone and iPad only allow it from the Home Screen. */
  | "needs-home-screen"
  | "blocked"
  | "off"
  | "on";

function isAppleMobileBrowser() {
  const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return isApple && !matchMedia("(display-mode: standalone)").matches;
}

const register = () => navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });

export async function readPushState(): Promise<PushState> {
  if (!PUBLIC_KEY) return "not-connected";
  if (isAppleMobileBrowser()) return "needs-home-screen";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const registration = await navigator.serviceWorker.getRegistration();
  return Notification.permission === "granted" && (await registration?.pushManager.getSubscription()) ? "on" : "off";
}

async function save(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON();
  const { ok } = await savePushSubscription({ endpoint: endpoint!, p256dh: keys!.p256dh, auth: keys!.auth });
  if (!ok) throw new Error("The subscription was not saved");
}

/** Call it straight from a tap: browsers refuse to ask otherwise. */
export async function turnPushOn(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off";
  await register();
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: PUBLIC_KEY! });
  try {
    await save(subscription);
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
  return "on";
}

/** Stops this browser. First locally, so it holds even without connection. */
export async function turnPushOff() {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager?.getSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  await browserSupabase().from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
}

/** Browsers replace subscriptions now and then, so each visit saves the current one. */
export async function keepPushCurrent() {
  if ((await readPushState()) !== "on") return;
  await register();
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription) await save(subscription);
}

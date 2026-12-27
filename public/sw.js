/*
 * Shows notifications with the app closed and opens the right page on a tap.
 * It does not cache anything: the planner always loads fresh.
 * The message format is defined in src/features/notifications/message.ts.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // Browsers require showing something for every push.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "Something new in your planner", {
      body: message.body || "Tap to see it.",
      tag: message.tag || undefined,
      renotify: Boolean(message.tag),
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      data: { url: message.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Only pages of this app, whatever the message says.
  let target = new URL("/", self.location.origin);
  try {
    const wanted = new URL(event.notification.data?.url ?? "/", self.location.origin);
    if (wanted.origin === self.location.origin) target = wanted;
  } catch {
    // Stay with the home page.
  }
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (!open) return self.clients.openWindow(target.href);
      // First, while the tap still counts as permission to focus.
      await open.focus().catch(() => undefined);
      // The page goes there by itself, which keeps it instant. If it is still
      // loading and does not answer, it is sent there instead.
      if (!(await askToOpen(open, target.pathname + target.search))) {
        await open.navigate(target.href).catch(() => self.clients.openWindow(target.href));
      }
    })(),
  );
});

function askToOpen(client, url) {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => resolve(true);
    setTimeout(() => resolve(false), 1000);
    client.postMessage({ type: "open", url }, [port2]);
  });
}

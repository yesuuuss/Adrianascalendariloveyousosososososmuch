import { expect, test, type APIRequestContext } from "@playwright/test";
import { JOBS_SECRET } from "./keys";
import { newCouple, newPerson, PASSWORD } from "./people";

const runJobs = async (request: APIRequestContext) => {
  const response = await request.post("/api/jobs/run", { headers: { authorization: `Bearer ${JOBS_SECRET}` } });
  expect(response.status()).toBe(200);
  return response.json();
};

test("the job only answers to its own secret", async ({ request }) => {
  expect((await request.post("/api/jobs/run")).status()).toBe(401);
  expect((await request.post("/api/jobs/run", { headers: { authorization: "Bearer guess" } })).status()).toBe(401);
  await runJobs(request);
});

test("an assigned to-do reaches the partner's bell and opens the to-do", async ({ browser }) => {
  const { a, b } = await newCouple(browser);
  await a.page.goto("/tasks");
  await a.page.getByRole("button", { name: "Add with a date and more" }).last().click();
  await a.page.getByLabel("What needs doing?").fill("Reservar restaurante");
  await a.page.getByRole("radio", { name: "Ana", exact: true }).check({ force: true });
  await a.page.getByRole("button", { name: "Save" }).click();
  await expect(a.page.getByText("Listo, it's on the list.")).toBeVisible();

  await b.page.reload();
  await b.page.getByRole("button", { name: "Notifications, 1 new" }).click();
  await b.page.getByRole("button", { name: /Leo put something on your list/ }).click();
  await expect(b.page.getByLabel("What needs doing?")).toHaveValue("Reservar restaurante");
  await b.page.reload();
  await expect(b.page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
  await expect(a.page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
});

test("a due reminder is announced once, and its link survives signing in", async ({ browser, request }) => {
  const { page, email } = await newPerson(browser, "Eva");
  await page.goto("/reminders");
  await page.getByRole("button", { name: "New reminder" }).click();
  await page.getByLabel("Don't let me forget…").fill("Tomar vitaminas");
  const past = new Date(Date.now() - 5 * 60_000);
  const local = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Guatemala", dateStyle: "short", timeStyle: "short" }).format(past);
  await page.getByLabel("Day").fill(local.slice(0, 10));
  await page.getByLabel("Time").fill(local.slice(11, 16));
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Listo, I won't let you forget.")).toBeVisible();

  await runJobs(request);
  await runJobs(request);
  await page.reload();
  await page.getByRole("button", { name: "Notifications, 1 new" }).click();
  await expect(page.getByRole("dialog")).toContainText("Tomar vitaminas");
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await page.getByRole("button", { name: "Close" }).click();

  // The same address a phone notification opens, with the session gone.
  const [response] = await Promise.all([page.waitForResponse((found) => found.url().includes("/rest/v1/reminders")), page.reload()]);
  const [{ id }] = (await response.json()) as { id: string }[];
  const phone = await (await browser.newContext({ timezoneId: "America/Guatemala" })).newPage();
  await phone.goto(`/reminders?reminder=${id}`);
  await expect(phone).toHaveURL(/sign-in\?next=/);
  await phone.getByLabel("Email").fill(email);
  await phone.getByLabel("Password").fill(PASSWORD);
  await phone.getByRole("button", { name: "Sign in" }).click();
  await expect(phone.getByLabel("Don't let me forget…")).toHaveValue("Tomar vitaminas");
});

test("the service worker shows a real push message and a tap opens its page", async ({ browser }) => {
  const { page, context } = await newPerson(browser, "Eva");
  await context.grantPermissions(["notifications"]);
  await page.goto("/");
  await expect(page.getByText("Coming up")).toBeVisible();
  const cdp = await context.newCDPSession(page);
  const registered = new Promise<string>((resolve) => {
    cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => registrations[0] && resolve(registrations[0].registrationId));
  });
  await cdp.send("ServiceWorker.enable");
  const starting = context.waitForEvent("serviceworker");
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    const { active } = await navigator.serviceWorker.ready;
    // "ready" can come a moment before it accepts messages.
    while (active!.state !== "activated") await new Promise((resolve) => setTimeout(resolve, 50));
  });
  const worker = context.serviceWorkers()[0] ?? (await starting);

  // Chrome hands this to the worker just like one that came from the network.
  await cdp.send("ServiceWorker.deliverPushMessage", {
    origin: new URL(page.url()).origin,
    registrationId: await registered,
    data: JSON.stringify({ title: "💌 Leo te dejó una nota", body: "Tap to read it.", url: "/tasks?filter=today", tag: "love_note" }),
  });
  type Scope = { registration: ServiceWorkerRegistration; dispatchEvent: (event: Event) => void; NotificationEvent: new (type: string, init: object) => Event };
  const shown = () => worker.evaluate(async () => (await (self as unknown as Scope).registration.getNotifications()).map(({ title, body }) => ({ title, body })));
  await expect.poll(shown).toEqual([{ title: "💌 Leo te dejó una nota", body: "Tap to read it." }]);

  await worker.evaluate(async () => {
    const scope = self as unknown as Scope;
    const [notification] = await scope.registration.getNotifications();
    scope.dispatchEvent(new scope.NotificationEvent("notificationclick", { notification }));
  });
  await expect(page).toHaveURL(/\/tasks\?filter=today/);
});

test("settings say what each device can do, and save what to mute", async ({ browser }) => {
  const { page } = await newPerson(browser, "Eva");
  await page.goto("/settings");
  await expect(page.getByText(/Get notified on this device|Notifications are blocked/)).toBeVisible();
  const titles = page.getByLabel("Show the names of plans and to-dos");
  await expect(titles).not.toBeChecked();
  await Promise.all([page.waitForResponse((response) => response.url().includes("user_settings") && response.ok()), page.getByLabel("New stickies").uncheck()]);
  await page.reload();
  await expect(page.getByLabel("New stickies")).not.toBeChecked();
  await expect(page.getByLabel("Notes para mí")).toBeChecked();

  const iphone = await browser.newContext({ storageState: await page.context().storageState(), userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
  const phone = await iphone.newPage();
  await phone.goto("/settings");
  await expect(phone.getByText("add this app to your Home Screen first")).toBeVisible();
});

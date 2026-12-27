import { expect, test, type Page } from "@playwright/test";
import { newCouple, newPerson, PHONE } from "./people";

const mine = (page: Page) => page.getByRole("region", { name: "Only mine" });
const ours = (page: Page) => page.getByRole("region", { name: "Ours" });
const API = "http://127.0.0.1:54399/rest/v1";

async function quickAdd(page: Page, list: "me" | "both", title: string) {
  await page.getByRole("textbox", { name: `Add something for ${list}` }).fill(title);
  await page.keyboard.press("Enter");
  await expect((list === "me" ? mine : ours)(page).getByText(title)).toBeVisible();
}

/** The headers of this person's own requests, to call the API by hand. */
async function apiHeaders(page: Page) {
  const [request] = await Promise.all([page.waitForRequest((found) => found.url().includes("/rest/v1/tasks")), page.reload()]);
  const { apikey, authorization } = await request.allHeaders();
  return { apikey, authorization, "content-type": "application/json", prefer: "return=representation" };
}

test("shared to-dos are for both, and private ones cannot be reached even by id", async ({ browser }) => {
  const { a, b } = await newCouple(browser);
  await a.page.goto("/tasks");
  await b.page.goto("/tasks");
  const received: Promise<string>[] = [];
  b.page.on("response", (response) => response.url().includes("/rest/v1/") && received.push(response.text().catch(() => "")));

  await quickAdd(a.page, "me", "A private: buy the ring");
  await quickAdd(a.page, "both", "A shared: comprar entradas 🎟️");
  await quickAdd(b.page, "me", "B private: his surprise");
  await quickAdd(b.page, "both", "B shared: súper");
  await a.page.reload();
  await b.page.reload();
  await expect(ours(b.page).getByText("A shared: comprar entradas 🎟️")).toBeVisible();
  await expect(ours(a.page).getByText("B shared: súper")).toBeVisible();
  await expect(b.page.getByText("A private")).toHaveCount(0);
  await expect(a.page.getByText("B private")).toHaveCount(0);

  // B asks the server directly for A's private to-do, knowing its id.
  const headersOfA = await apiHeaders(a.page);
  const headersOfB = await apiHeaders(b.page);
  const all = (await (await a.page.request.get(`${API}/tasks?select=id,title`, { headers: headersOfA })).json()) as { id: string; title: string }[];
  const secret = all.find(({ title }) => title.startsWith("A private"))!.id;
  const direct = `${API}/tasks?id=eq.${secret}`;
  expect(await (await b.page.request.get(direct, { headers: headersOfB })).json()).toEqual([]);
  expect(await (await b.page.request.patch(direct, { headers: headersOfB, data: { title: "hacked" } })).json()).toEqual([]);
  expect(await (await b.page.request.delete(direct, { headers: headersOfB })).json()).toEqual([]);
  const reminder = await b.page.request.post(`${API}/task_reminders`, { headers: headersOfB, data: { task_id: secret, remind_at: "2027-01-01T00:00:00Z" } });
  expect(reminder.ok()).toBe(false);
  await b.page.goto(`/tasks?task=${secret}`);
  await expect(b.page.getByText("That to-do isn't here anymore.")).toBeVisible();
  await a.page.reload();
  await expect(mine(a.page).getByText("A private: buy the ring")).toBeVisible();

  // Ticked by one, done for both, and reopened by the other.
  await ours(a.page).getByRole("checkbox", { name: "Done: A shared: comprar entradas 🎟️" }).click();
  await expect(a.page.getByText("Done. Uno menos.")).toBeVisible();
  await b.page.goto("/tasks?filter=done");
  await expect(ours(b.page).getByText("Done by Leo")).toBeVisible();
  await ours(b.page).getByRole("checkbox", { name: "Done: A shared: comprar entradas 🎟️" }).click();
  await expect(b.page.getByText("Back on the list.")).toBeVisible();
  await a.page.goto("/tasks");
  await expect(ours(a.page).getByRole("checkbox", { name: "Done: A shared: comprar entradas 🎟️" })).toHaveAttribute("aria-checked", "false");

  const everything = (await Promise.all(received)).join("\n");
  expect(everything).toContain("comprar entradas");
  expect(everything).not.toContain("buy the ring");
});

test("a to-do keeps its details, shows when it is late and can be deleted", async ({ browser }) => {
  const { page } = await newPerson(browser, "Eva", { viewport: PHONE, hasTouch: true, isMobile: true });
  await page.goto("/calendar?view=month&date=2027-03-10");
  await page.getByRole("button", { name: "New plan" }).click();
  await page.getByLabel("What's the plan?").fill("Flight home");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: /Flight home/ }).click();

  // From the plan itself.
  await page.getByRole("button", { name: "Add a to-do" }).click();
  await page.getByLabel("What needs doing?").fill("Pack las maletas");
  await page.getByLabel("Due (optional)").fill("2020-01-02");
  await page.getByLabel("Priority").selectOption("high");
  await page.getByLabel("Remind me").selectOption("day-before");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Listo, it's on the list.")).toBeVisible();
  await page.getByRole("button", { name: /Flight home/ }).click();
  await expect(page.getByRole("region", { name: "To-dos for this plan" })).toContainText("Pack las maletas");

  await page.goto("/tasks");
  const row = mine(page).getByRole("listitem").filter({ hasText: "Pack las maletas" });
  await expect(row).toContainText(/\d+ days late/);
  await expect(row).toContainText("Important");
  await expect(row).toContainText("Flight home");
  await expect(row).toContainText("9:00 AM");
  await expect(mine(page).getByRole("heading", { name: "Late" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await row.getByRole("button").click();
  await expect(page.getByLabel("Remind me")).toHaveValue("day-before");
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Yes, delete it" }).click();
  await expect(mine(page).getByText("Pack las maletas")).toHaveCount(0);
});

test("reminders repeat, show on the home page and move on when done", async ({ browser }) => {
  const { a, b } = await newCouple(browser);
  await a.page.goto("/reminders");
  await a.page.getByRole("button", { name: "New reminder" }).click();
  await a.page.getByLabel("Don't let me forget…").fill("Water the plantas");
  await a.page.getByLabel("Day").fill("2026-01-05");
  await a.page.getByLabel("Repeats").selectOption("DAILY");
  await a.page.getByText("Ana and me").click();
  await a.page.getByRole("button", { name: "Save" }).click();
  await expect(a.page.getByRole("region", { name: "Still waiting" })).toContainText("Water the plantas");

  // Shared: B sees it at home and marks it done for both.
  await b.page.goto("/");
  await b.page.getByRole("checkbox", { name: "Done: Water the plantas" }).click();
  await expect(b.page.getByText(/Done\. Next one on/)).toBeVisible();
  await a.page.reload();
  await expect(a.page.getByText("Water the plantas")).toBeVisible();
  await expect(a.page.getByRole("region", { name: "Still waiting" })).toHaveCount(0);

  // Private: only its owner.
  await a.page.getByRole("button", { name: "New reminder" }).click();
  await a.page.getByLabel("Don't let me forget…").fill("Pick up her present");
  await a.page.getByRole("button", { name: "Save" }).click();
  await expect(a.page.getByText("Pick up her present")).toBeVisible();
  await b.page.goto("/reminders");
  await expect(b.page.getByText("Water the plantas")).toBeVisible();
  await expect(b.page.getByText("Pick up her present")).toHaveCount(0);
});

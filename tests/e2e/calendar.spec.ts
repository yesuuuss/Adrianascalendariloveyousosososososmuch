import { expect, test, type Page } from "@playwright/test";
import { newCouple, newPerson, PHONE } from "./people";

// A Wednesday in a month where nothing else happens.
const DAY = "2027-03-10";
const calendarOn = (page: Page, view: string, date = DAY) => page.goto(`/calendar?view=${view}&date=${date}`);
/** The part of the page that lists the plans of the selected day. */
const dayPage = (page: Page) => page.getByRole("region", { name: /^Plans for/ });
const saved = (page: Page) => expect(page.getByText(/Listo, it's on the calendar|Changes saved|Changed just this one/)).toBeVisible();

type Plan = { calendar?: string; onlyMe?: boolean; both?: string; from?: string; to?: string };

async function addPlan(page: Page, title: string, { calendar = "Us", onlyMe, both, from = "18:00", to = "19:00" }: Plan = {}) {
  await dayPage(page).getByRole("button", { name: "Add a plan" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("What's the plan?").fill(title);
  await form.getByLabel("At", { exact: true }).fill(from);
  await form.getByLabel("Ends at").fill(to);
  await form.getByText(calendar, { exact: false }).first().click();
  if (onlyMe) await form.getByText("Only me").click();
  if (both) await form.getByText(both).click();
  await form.getByRole("button", { name: "Save" }).click();
  await saved(page);
  await expect(dayPage(page).getByText(title)).toBeVisible();
}

test("shared plans reach the other browser and private ones never do", async ({ browser }) => {
  const { a, b } = await newCouple(browser);
  await calendarOn(a.page, "month");
  await calendarOn(b.page, "month");

  // Everything the server ever sends to B, to be sure nothing is just hidden.
  const received: Promise<string>[] = [];
  b.page.on("response", (response) => response.url().includes("/rest/v1/") && received.push(response.text().catch(() => "")));

  await addPlan(a.page, "A shared: tacos y movie ❤️");
  await addPlan(a.page, "A private: surprise", { onlyMe: true });
  await addPlan(a.page, "A work: budget", { calendar: "Work" });
  await addPlan(a.page, "A work: office party", { calendar: "Work", both: "Ana and me" });

  await b.page.reload();
  const seenByB = dayPage(b.page);
  await expect(seenByB.getByText("A shared: tacos y movie ❤️")).toBeVisible();
  await expect(seenByB.getByText("A work: office party")).toBeVisible();
  await expect(seenByB.getByText("A private: surprise")).toHaveCount(0);
  await expect(seenByB.getByText("A work: budget")).toHaveCount(0);

  await addPlan(b.page, "B shared: brunch");
  await addPlan(b.page, "B private: his gift", { onlyMe: true });
  // A does nothing: the plan arrives by itself.
  await expect(dayPage(a.page).getByText("B shared: brunch")).toBeVisible({ timeout: 40_000 });
  await expect(dayPage(a.page).getByText("B private: his gift")).toHaveCount(0);

  const everything = (await Promise.all(received)).join("\n");
  expect(everything).toContain("tacos y movie ❤️");
  expect(everything).not.toContain("surprise");
  expect(everything).not.toContain("budget");

  // Only its creator can hide a shared plan; the other can still edit it.
  await seenByB.getByRole("button", { name: /tacos y movie/ }).click();
  await expect(b.page.getByRole("dialog")).toContainText("added by Leo");
  await b.page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(b.page.getByRole("radio", { name: "Only me" })).toBeDisabled();
  await b.page.getByLabel("Where").fill("La Antigua");
  await b.page.getByRole("button", { name: "Save" }).click();
  await saved(b.page);
  await a.page.reload();
  await expect(dayPage(a.page).getByRole("button", { name: /tacos y movie/ })).toContainText("La Antigua");

  // Turned private later, it leaves the partner's calendar.
  await dayPage(a.page).getByRole("button", { name: /tacos y movie/ }).click();
  await a.page.getByRole("button", { name: "Edit", exact: true }).click();
  await a.page.getByText("Only me").click();
  await a.page.getByRole("button", { name: "Save" }).click();
  await saved(a.page);
  await b.page.reload();
  await expect(seenByB.getByText("B shared: brunch")).toBeVisible();
  await expect(seenByB.getByText("tacos y movie")).toHaveCount(0);
});

test("plans are created, moved, resized, undone and deleted with the mouse", async ({ browser }) => {
  const { page } = await newPerson(browser, "Eva", { viewport: { width: 1440, height: 900 } });
  await calendarOn(page, "week");
  const hours = page.getByTestId("hours");
  const box = async () => (await hours.boundingBox())!;
  const at = async (dayIndex: number, hour: number) => {
    const { x, y, width } = await box();
    return [x + ((dayIndex + 0.5) * width) / 7, y + hour * 56] as const;
  };
  async function drag(from: readonly [number, number], to: readonly [number, number]) {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(from[0] + 8, from[1] + 8);
    await page.mouse.move(...to, { steps: 8 });
    await page.mouse.up();
  }

  // Click on Tuesday at 10.
  await page.mouse.click(...(await at(2, 10.2)));
  await expect(page.getByLabel("Starts")).toHaveValue("2027-03-09");
  await expect(page.getByLabel("At", { exact: true })).toHaveValue("10:00");
  await page.getByLabel("What's the plan?").fill("Gym");
  await page.getByRole("button", { name: "Save" }).click();
  await saved(page);
  const gym = (time: string) => page.getByRole("button", { name: `Gym, ${time}, only you` });
  await expect(gym("10:00 AM – 11:00 AM")).toBeVisible();

  // To Thursday at 1.
  await drag(await at(2, 10.5), await at(4, 13.5));
  await expect(gym("1:00 PM – 2:00 PM")).toBeVisible();
  await expect(page.getByText("Moved.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(gym("10:00 AM – 11:00 AM")).toBeVisible();
  await drag(await at(2, 10.5), await at(4, 13.5));

  // Longer, by its lower edge, and still so after a reload.
  const handle = (await page.getByTestId("resize").boundingBox())!;
  await drag([handle.x + handle.width / 2, handle.y + 5], [handle.x + handle.width / 2, handle.y + 5 + 84]);
  await expect(gym("1:00 PM – 3:30 PM")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(gym("1:00 PM – 3:30 PM")).toBeVisible();

  // In the month, to another week. The hours stay.
  await page.getByRole("button", { name: "Month" }).click();
  const chip = page.getByRole("listitem").getByRole("button", { name: /Gym/ });
  const from = (await chip.first().boundingBox())!;
  const target = (await page.getByRole("button", { name: /^Friday, March 26/ }).boundingBox())!;
  await drag([from.x + 20, from.y + 8], [target.x + 20, target.y + 20]);
  await page.getByRole("button", { name: /^Friday, March 26, 1 plan/ }).click();
  await expect(dayPage(page)).toContainText("1:00 PM – 3:30 PM");

  await dayPage(page).getByRole("button", { name: /Gym/ }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Yes, delete it" }).click();
  await expect(dayPage(page).getByText("Nothing planned.")).toBeVisible();
});

test("repeating plans can change or stop one at a time", async ({ browser }) => {
  const { page } = await newPerson(browser, "Eva", { viewport: { width: 1440, height: 900 } });
  await calendarOn(page, "month");
  await dayPage(page).getByRole("button", { name: "Add a plan" }).click();
  await page.getByLabel("What's the plan?").fill("Clase de piano");
  await page.getByText("Place, people, reminder and more").click();
  await page.getByLabel("Repeats").selectOption("WEEKLY");
  await page.getByLabel("Remind me").selectOption("60");
  await page.getByRole("button", { name: "Save" }).click();
  await saved(page);
  const withPlan = page.getByRole("button", { name: /^Wednesday, .*, 1 plan$/ });
  await expect(withPlan).toHaveCount(4); // March 10, 17, 24 and 31

  await page.getByRole("button", { name: /^Wednesday, March 17/ }).click();
  await dayPage(page).getByRole("button", { name: /Clase de piano/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Every week on Wed");
  await expect(page.getByRole("dialog")).toContainText("1 hour before");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: "Just this one" }).click();
  await page.getByLabel("What's the plan?").fill("Recital 🎹");
  await page.getByRole("button", { name: "Save" }).click();
  await saved(page);
  await expect(dayPage(page)).toContainText("Recital 🎹");

  await page.getByRole("button", { name: /^Wednesday, March 24/ }).click();
  await dayPage(page).getByRole("button", { name: /Clase de piano/ }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "This and the next ones" }).click();
  await expect(withPlan).toHaveCount(2);
  await page.reload();
  await expect(withPlan).toHaveCount(2);

  // A change to the whole series keeps the one that was changed by hand.
  await page.getByRole("button", { name: /^Wednesday, March 10/ }).click();
  await dayPage(page).getByRole("button", { name: /Clase de piano/ }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: "All of them" }).click();
  await page.getByLabel("What's the plan?").fill("Piano class");
  await page.getByRole("button", { name: "Save" }).click();
  await saved(page);
  await expect(dayPage(page)).toContainText("Piano class");
  await page.getByRole("button", { name: /^Wednesday, March 17/ }).click();
  await expect(dayPage(page)).toContainText("Recital 🎹");
});

test("on a phone a plan takes three steps, and a long press moves it", async ({ browser }) => {
  const { page, context } = await newPerson(browser, "Eva", { viewport: PHONE, hasTouch: true, isMobile: true });
  await calendarOn(page, "month");
  await page.getByRole("button", { name: "New plan" }).tap();
  await page.getByLabel("What's the plan?").fill("Café");
  await page.getByRole("button", { name: "Save" }).tap();
  await saved(page);
  await expect(dayPage(page)).toContainText("9:00 AM – 10:00 AM");

  await page.getByRole("button", { name: "Day", exact: true }).tap();
  const plan = page.getByRole("button", { name: /^Café, / });
  await plan.scrollIntoViewIfNeeded();
  const { x, y } = (await plan.boundingBox())!;
  const touch = await context.newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", dy = 0) =>
    touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x + 60, y: y + 20 + dy }] });

  // A quick swipe scrolls and changes nothing.
  await send("touchStart");
  for (const dy of [-10, -25, -40]) await send("touchMove", dy);
  await send("touchEnd");
  await expect(page.getByText("Moved.")).toHaveCount(0);
  await expect(plan).toHaveAccessibleName(/9:00 AM – 10:00 AM/);

  await plan.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const box = (await plan.boundingBox())!;
  const point = (dy: number) => ({ x: box.x + 60, y: box.y + 20 + dy });
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point(0)] });
  await page.waitForTimeout(500);
  for (const dy of [14, 28, 42, 56]) await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point(dy)] });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(plan).toHaveAccessibleName(/10:00 AM – 11:00 AM/);

  for (const view of ["month", "week", "day", "agenda"]) {
    await calendarOn(page, view);
    await expect(page.getByText("Café").filter({ visible: true }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), view).toBeLessThanOrEqual(0);
  }
});

test("people make their own calendars, and hiding one hides its plans", async ({ browser }) => {
  const { a, b } = await newCouple(browser);
  await calendarOn(a.page, "month");
  const sidebar = a.page.getByRole("region", { name: "Calendars" });
  await sidebar.getByRole("button", { name: "New calendar" }).click();
  await a.page.getByLabel("Name").fill("Comida rica");
  await a.page.getByRole("button", { name: "🍝" }).click();
  await a.page.getByRole("radio", { name: "Fern" }).check({ force: true });
  await a.page.getByText("Ana and me").click();
  await a.page.getByRole("button", { name: "Create calendar" }).click();
  await expect(sidebar.getByRole("button", { name: "Comida rica Shared" })).toBeVisible();

  await addPlan(a.page, "Pepián night", { calendar: "Comida rica" });
  await sidebar.getByRole("button", { name: "Comida rica Shared" }).click();
  await expect(dayPage(a.page).getByText("Pepián night")).toHaveCount(0);

  await calendarOn(b.page, "month");
  await expect(dayPage(b.page).getByText("Pepián night")).toBeVisible();
  await addPlan(b.page, "Secret cake", { calendar: "Comida rica", onlyMe: true });

  // A cannot delete it by accident with something of B inside.
  await sidebar.getByRole("button", { name: "Edit Comida rica" }).click();
  await a.page.getByRole("button", { name: "Delete" }).click();
  await a.page.getByRole("button", { name: "Delete calendar and plans" }).click();
  await expect(a.page.getByText("Ana has plans in this calendar, maybe some you can't see.")).toBeVisible();
  await b.page.reload();
  await expect(dayPage(b.page).getByText("Secret cake")).toBeVisible();
});

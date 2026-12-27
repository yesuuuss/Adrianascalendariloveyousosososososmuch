import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { acceptCode, createCode, newPerson, PASSWORD, PHONE } from "./people";

const PASSPHRASE = "una frase muy privada";

test("two people join, greet each other with nicknames and keep their own settings", async ({ browser }) => {
  const ana = await newPerson(browser, "Ana");
  const leo = await newPerson(browser, "Leo", { viewport: PHONE });

  const code = await createCode(ana.page);
  await acceptCode(leo.page, "AAAAA-AAAAA");
  await expect(leo.page.getByText("That code doesn't exist")).toBeVisible();
  await acceptCode(leo.page, code.toLowerCase());
  await expect(leo.page.getByText("Notes from Ana will show up here.")).toBeVisible();

  await ana.page.goto("/settings");
  await expect(ana.page.getByText("You share this planner with Leo.")).toBeVisible();
  await ana.page.getByLabel("What do you call Leo?").fill("mi sol");
  await ana.page.getByRole("button", { name: "Save nicknames" }).click();
  await expect(ana.page.getByText("Nicknames saved.")).toBeVisible();
  await expect(ana.page.getByLabel("What do you call Leo?")).toHaveValue("mi sol");
  await leo.page.reload();
  await expect(leo.page.getByRole("heading", { level: 1 })).toContainText("mi sol");

  // Theme and hidden calendars are saved to one account only.
  const calendar = (page: Page) => page.getByRole("button", { name: /^Us Shared/ });
  await expect(calendar(ana.page)).toHaveAttribute("aria-pressed", "true");
  await Promise.all([
    ana.page.waitForResponse((response) => response.url().includes("calendar_visibility") && response.ok()),
    calendar(ana.page).click(),
  ]);
  await Promise.all([
    ana.page.waitForResponse((response) => response.url().includes("user_settings") && response.ok()),
    ana.page.getByText("🌙 Dark").click(),
  ]);
  await ana.page.evaluate(() => localStorage.clear());
  await ana.page.reload();
  await expect(ana.page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(calendar(ana.page)).toHaveAttribute("aria-pressed", "false");
  await leo.page.reload();
  await expect(leo.page.locator("html")).toHaveAttribute("data-theme", "light");
  await leo.page.getByRole("button", { name: "More" }).click();
  await expect(calendar(leo.page)).toHaveAttribute("aria-pressed", "true");
});

test("a private space opens only with the passphrase or the recovery code", async ({ browser }) => {
  const { page, email } = await newPerson(browser, "Eva");
  const sent: string[] = [];
  page.on("request", (request) => sent.push(request.url() + (request.postData() ?? "")));

  await page.goto("/settings");
  await page.getByLabel("New passphrase").fill(PASSPHRASE);
  await page.getByLabel("Repeat it").fill(PASSPHRASE);
  await page.getByRole("button", { name: "Continue" }).click();
  const recoveryCode = (await page.getByText(/^([2-9A-Z]{4}-){5}[2-9A-Z]{4}$/).textContent())!;
  await page.getByLabel("I saved it").check();
  await page.getByRole("button", { name: "Turn on my private space" }).click();
  await expect(page.getByText("Open on this device")).toBeVisible();

  // Closed again after a reload, unless this device is told to remember it.
  await page.reload();
  await page.getByLabel("Passphrase", { exact: true }).fill("una frase equivocada");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByText("That doesn't open your private space")).toBeVisible();
  await page.getByLabel("Passphrase", { exact: true }).fill(PASSPHRASE);
  await page.getByLabel("Keep it open").check();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByText("Open on this device")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Open on this device")).toBeVisible();

  // Signing out forgets it. The recovery code sets a new passphrase.
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Eva");
  await page.goto("/settings");
  await page.getByRole("button", { name: "Forgot my passphrase" }).click();
  await page.getByLabel("Recovery code").fill(recoveryCode);
  await page.getByLabel("New passphrase").fill("otra frase muy privada");
  await page.getByLabel("Repeat it").fill("otra frase muy privada");
  await page.getByRole("button", { name: "Change passphrase and open" }).click();
  await expect(page.getByText("Open on this device")).toBeVisible();

  const traffic = sent.join("\n");
  expect(traffic).toContain("key_by_passphrase");
  for (const secret of [PASSPHRASE, encodeURIComponent(PASSPHRASE), recoveryCode, "otra frase muy privada"]) {
    expect(traffic).not.toContain(secret);
  }
});

test("an emailed link sets a new password on another device", async ({ browser }) => {
  const { email } = await newPerson(browser, "Zoe");
  const page = await (await browser.newContext()).newPage();
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send link" }).click();
  await expect(page.getByText("If there's an account with that email")).toBeVisible();

  // The local server prints a plain-text email instead of sending ours, so
  // this builds the link the way supabase/templates/recovery.html does.
  const tokens = [...readFileSync("tests/e2e/.tmp/server.log", "utf8").matchAll(/verify\?token=([\w-]+)&type=recovery/g)];
  const link = `/auth/callback?token_hash=${tokens.at(-1)![1]}&type=recovery`;
  const phone = await (await browser.newContext({ viewport: PHONE })).newPage();
  await phone.goto(link);
  await phone.getByLabel("Password").fill("another long password");
  await phone.getByRole("button", { name: "Save password" }).click();
  await expect(phone.getByRole("heading", { level: 1 })).toContainText("Zoe");

  await page.goto("/sign-in");
  for (const [password, result] of [[PASSWORD, "don't match"], ["another long password", "Coming up"]]) {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText(result)).toBeVisible();
  }
  await phone.goto(link);
  await expect(phone).toHaveURL(/link=invalid/);
});

test("signed-out visitors and crafted links go to the sign-in page", async ({ page }) => {
  for (const path of ["/", "/settings", "/calendar", "/tasks", "/welcome", "/new-password"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
  await page.goto("/auth/callback?token_hash=fake&type=recovery&next=https://example.com");
  await expect(page).toHaveURL(/localhost:3100\/sign-in\?link=invalid/);
  await expect(page.getByText("That link was already used")).toBeVisible();
});

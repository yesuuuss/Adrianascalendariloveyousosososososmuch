import { expect, type Browser, type Page } from "@playwright/test";

export const PASSWORD = "a long password";
export const PHONE = { width: 390, height: 844 };

export async function newPerson(browser: Browser, name: string, options = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const email = `${name.toLowerCase()}-${Date.now()}@example.com`;
  await page.goto("/");
  await expect(page).toHaveURL(/sign-in/);
  await page.getByRole("link", { name: "Create an account" }).click();
  // Both forms have the same fields: wait for the right one.
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: `Hola, ${name}` })).toBeVisible();
  return { page, email, context };
}

export async function createCode(page: Page) {
  await page.getByRole("button", { name: "Create code" }).click();
  return (await page.getByText(/^[2-9A-Z]{5}-[2-9A-Z]{5}$/).textContent())!;
}

export async function acceptCode(page: Page, code: string) {
  await page.getByLabel("Code").fill(code);
  await page.getByRole("button", { name: "Join accounts" }).click();
}

/** Two people in two separate browsers, already joined. */
export async function newCouple(browser: Browser, partnerOptions = {}) {
  const a = await newPerson(browser, "Leo", { viewport: { width: 1440, height: 900 } });
  const b = await newPerson(browser, "Ana", { viewport: { width: 1440, height: 900 }, ...partnerOptions });
  await acceptCode(b.page, await createCode(a.page));
  await expect(b.page.getByText("Notes from Leo will show up here.")).toBeVisible();
  return { a, b };
}

import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";

const PASSWORD = "a long password";
const PASSPHRASE = "una frase muy privada";
const PHONE = { width: 390, height: 844 };

async function newPerson(browser: Browser, name: string, options = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const email = `${name.toLowerCase()}-${Date.now()}@example.com`;
  await page.goto("/");
  await expect(page).toHaveURL(/sign-in/);
  await page.getByRole("link", { name: "Crear una cuenta" }).click();
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Tu nombre").fill(name);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: `Hola, ${name}` })).toBeVisible();
  return { page, email, context };
}

async function createCode(page: Page) {
  await page.getByRole("button", { name: "Crear código" }).click();
  return (await page.getByText(/^[2-9A-Z]{5}-[2-9A-Z]{5}$/).textContent())!;
}

async function acceptCode(page: Page, code: string) {
  await page.getByLabel("Código").fill(code);
  await page.getByRole("button", { name: "Unir cuentas" }).click();
}

test("two people join, greet each other with nicknames and keep their own settings", async ({ browser }) => {
  const ana = await newPerson(browser, "Ana");
  const leo = await newPerson(browser, "Leo", { viewport: PHONE });

  const code = await createCode(ana.page);
  await acceptCode(leo.page, "AAAAA-AAAAA");
  await expect(leo.page.getByText("Ese código no existe")).toBeVisible();
  await acceptCode(leo.page, code.toLowerCase());
  await expect(leo.page.getByText("Aquí aparecerán las notas que te deje Ana.")).toBeVisible();

  await ana.page.goto("/settings");
  await expect(ana.page.getByText("Compartes esta agenda con Leo.")).toBeVisible();
  await ana.page.getByLabel("¿Cómo le dices a Leo?").fill("mi sol");
  await ana.page.getByRole("button", { name: "Guardar apodos" }).click();
  await expect(ana.page.getByText("Apodos guardados.")).toBeVisible();
  await expect(ana.page.getByLabel("¿Cómo le dices a Leo?")).toHaveValue("mi sol");
  await leo.page.reload();
  await expect(leo.page.getByRole("heading", { level: 1 })).toContainText("mi sol");

  // Theme and hidden calendars are saved to one account only.
  const calendar = (page: Page) => page.getByRole("button", { name: /Nosotros Compartido/ });
  await expect(calendar(ana.page)).toHaveAttribute("aria-pressed", "true");
  await Promise.all([
    ana.page.waitForResponse((response) => response.url().includes("calendar_visibility") && response.ok()),
    calendar(ana.page).click(),
  ]);
  await Promise.all([
    ana.page.waitForResponse((response) => response.url().includes("user_settings") && response.ok()),
    ana.page.getByText("Oscuro").click(),
  ]);
  await ana.page.evaluate(() => localStorage.clear());
  await ana.page.reload();
  await expect(ana.page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(calendar(ana.page)).toHaveAttribute("aria-pressed", "false");
  await leo.page.reload();
  await expect(leo.page.locator("html")).toHaveAttribute("data-theme", "light");
  await leo.page.getByRole("button", { name: "Más secciones" }).click();
  await expect(calendar(leo.page)).toHaveAttribute("aria-pressed", "true");
});

test("a private space opens only with the passphrase or the recovery code", async ({ browser }) => {
  const { page, email } = await newPerson(browser, "Eva");
  const sent: string[] = [];
  page.on("request", (request) => sent.push(request.url() + (request.postData() ?? "")));

  await page.goto("/settings");
  await page.getByLabel("Frase privada nueva").fill(PASSPHRASE);
  await page.getByLabel("Repite la frase").fill(PASSPHRASE);
  await page.getByRole("button", { name: "Continuar" }).click();
  const recoveryCode = (await page.getByText(/^([2-9A-Z]{4}-){5}[2-9A-Z]{4}$/).textContent())!;
  await page.getByLabel("Ya lo guardé").check();
  await page.getByRole("button", { name: "Activar espacio privado" }).click();
  await expect(page.getByText("Abierto en este dispositivo")).toBeVisible();

  // Closed again after a reload, unless this device is told to remember it.
  await page.reload();
  await page.getByLabel("Frase privada").fill("una frase equivocada");
  await page.getByRole("button", { name: "Abrir" }).click();
  await expect(page.getByText("Eso no abre tu espacio privado")).toBeVisible();
  await page.getByLabel("Frase privada").fill(PASSPHRASE);
  await page.getByLabel("Mantener abierto").check();
  await page.getByRole("button", { name: "Abrir" }).click();
  await expect(page.getByText("Abierto en este dispositivo")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Abierto en este dispositivo")).toBeVisible();

  // Signing out forgets it. The recovery code sets a new passphrase.
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Eva");
  await page.goto("/settings");
  await page.getByRole("button", { name: "Olvidé mi frase" }).click();
  await page.getByLabel("Código de recuperación").fill(recoveryCode);
  await page.getByLabel("Frase privada nueva").fill("otra frase muy privada");
  await page.getByLabel("Repite la frase").fill("otra frase muy privada");
  await page.getByRole("button", { name: "Cambiar frase y abrir" }).click();
  await expect(page.getByText("Abierto en este dispositivo")).toBeVisible();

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
  await page.getByLabel("Correo").fill(email);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByText("Si hay una cuenta con ese correo")).toBeVisible();

  // The local server prints a plain-text email instead of sending ours, so
  // this builds the link the way supabase/templates/recovery.html does.
  const tokens = [...readFileSync("tests/e2e/.tmp/server.log", "utf8").matchAll(/verify\?token=([\w-]+)&type=recovery/g)];
  const link = `/auth/callback?token_hash=${tokens.at(-1)![1]}&type=recovery`;
  const phone = await (await browser.newContext({ viewport: PHONE })).newPage();
  await phone.goto(link);
  await phone.getByLabel("Contraseña").fill("another long password");
  await phone.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(phone.getByRole("heading", { level: 1 })).toContainText("Zoe");

  await page.goto("/sign-in");
  for (const [password, result] of [[PASSWORD, "no coinciden"], ["another long password", "Tu día"]]) {
    await page.getByLabel("Correo").fill(email);
    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByText(result)).toBeVisible();
  }
  await phone.goto(link);
  await expect(phone).toHaveURL(/link=invalid/);
});

test("signed-out visitors and crafted links go to the sign-in page", async ({ page }) => {
  for (const path of ["/", "/settings", "/calendar", "/welcome", "/new-password"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
  await page.goto("/auth/callback?token_hash=fake&type=recovery&next=https://example.com");
  await expect(page).toHaveURL(/localhost:3100\/sign-in\?link=invalid/);
  await expect(page.getByText("Ese enlace ya se usó")).toBeVisible();
});

import { expect, test } from "@playwright/test";
import { newCouple, PASSWORD } from "./people";

test("deleting an account explains itself and leaves shared plans with the partner", async ({ browser }) => {
  const { a, b } = await newCouple(browser);
  for (const [title, privately] of [["Our anniversary dinner", false], ["Only mine", true]] as const) {
    await a.page.goto("/calendar?view=month&date=2027-03-10");
    await a.page.getByRole("button", { name: "Add a plan" }).click();
    await a.page.getByLabel("What's the plan?").fill(title);
    if (privately) await a.page.getByText("Only me").click();
    await a.page.getByRole("button", { name: "Save" }).click();
    await expect(a.page.getByText("Listo, it's on the calendar.")).toBeVisible();
  }

  await a.page.goto("/settings");
  await a.page.getByRole("button", { name: "Delete my account…" }).click();
  const dialog = a.page.getByRole("dialog");
  for (const topic of ["Private data", "Shared data", "Memories", "Love notes", "Events", "To-dos"]) {
    await expect(dialog.getByText(topic, { exact: true })).toBeVisible();
  }
  await dialog.getByLabel("I understand").check();
  await dialog.getByLabel("Your password").fill("not my password");
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(dialog.getByText("Nothing was deleted.")).toBeVisible();

  await dialog.getByLabel("I understand").check();
  await dialog.getByLabel("Your password").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(a.page.getByText("Your account was deleted.")).toBeVisible();
  await a.page.getByLabel("Email").fill(a.email);
  await a.page.getByLabel("Password").fill(PASSWORD);
  await a.page.getByRole("button", { name: "Sign in" }).click();
  await expect(a.page.getByText("don't match")).toBeVisible();

  await b.page.goto("/calendar?view=month&date=2027-03-10");
  await b.page.getByRole("region", { name: /^Plans for/ }).getByRole("button", { name: /Our anniversary dinner/ }).click();
  await expect(b.page.getByRole("dialog")).toContainText("added by Leo");
  await expect(b.page.getByText("Only mine")).toHaveCount(0);
  await b.page.goto("/settings");
  await expect(b.page.getByText("Everything you two shared is still here.")).toBeVisible();
});

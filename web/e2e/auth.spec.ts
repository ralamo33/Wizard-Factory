import { randomUUID } from "node:crypto";

import { expect, test } from "./fixtures.ts";

test.use({ video: "on" });

test("a new user signs up, signs out and signs back in", async ({ page }) => {
  const email = `e2e-${randomUUID()}@example.com`;
  const password = `${randomUUID()}Aa1!`;
  const signOut = page.getByRole("button", { name: "Sign out", exact: true });

  await test.step("sign up with an email and password", async () => {
    await page.goto("/sign-up");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    const profile = page.waitForResponse((response) => response.url().includes("/ensureProfile") && response.request().method() === "POST");

    await page.getByRole("button", { name: "Create account", exact: true }).click();
    expect((await profile).status()).toBe(200);

    await expect(page.getByText(email, { exact: true })).toBeVisible();
    await expect(signOut).toBeVisible();
  });

  await test.step("sign out", async () => {
    await signOut.click();

    await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
    await expect(page.getByText(email, { exact: true })).toBeHidden();
  });

  await test.step("sign back in", async () => {
    await page.getByRole("link", { name: "Sign in", exact: true }).click();
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();

    await expect(page.getByText(email, { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "How it works", exact: true })).toBeVisible();
  });
});

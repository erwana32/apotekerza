import { expect, test } from "@playwright/test";

test("an anonymous visitor lands on the login page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Masuk ke Apotek Erza" })).toBeVisible();
});

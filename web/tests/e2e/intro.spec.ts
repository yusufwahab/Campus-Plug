import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// A first-time visitor: nothing in storage.
test.use({ storageState: { cookies: [], origins: [] } });

test("first visit shows the intro once; it can be stepped through or skipped", async ({ page }) => {
  await page.goto("/");
  const intro = page.getByRole("dialog", { name: "Welcome to Kampus Trade" });
  await expect(intro).toBeVisible();
  await expect(intro.getByRole("heading", { name: "Welcome to Kampus Trade." })).toBeVisible();
  const results = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);

  for (const heading of ["Whatever you need", "Book a service", "Chat first", "Got something?", "You're in."]) {
    await intro.getByRole("button", { name: "Next" }).click();
    await expect(intro.getByRole("heading", { name: new RegExp(heading) })).toBeVisible();
  }
  await expect(intro.getByRole("link", { name: "I want to sell" })).toHaveAttribute("href", "/signup?as=seller");
  await intro.getByRole("button", { name: "Start exploring" }).click();
  await expect(intro).toBeHidden();
  await expect(page.getByRole("heading", { name: /Buy and sell on your campus/ })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: /Buy and sell on your campus/ })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Welcome to Kampus Trade" })).toHaveCount(0);
});

test("the intro can be skipped and never covers a shared listing link", async ({ page }) => {
  await page.goto("/search?q=Meat%20pie");
  await expect(page.getByRole("dialog", { name: "Welcome to Kampus Trade" })).toHaveCount(0);
  await page.goto("/");
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByRole("dialog", { name: "Welcome to Kampus Trade" })).toBeHidden();
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(scroll).toBeLessThanOrEqual(0);
});

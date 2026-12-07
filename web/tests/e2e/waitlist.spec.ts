import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { loginAdmin } from "./helpers";

test("waitlist: a teaser with no branding, no navigation and no links", async ({ page }) => {
  await page.goto("/waitlist?src=qr-test");
  await expect(page).toHaveTitle("Soon.");
  await expect(page.getByRole("heading", { name: "You found it." })).toBeVisible();
  await expect(page.getByText("Something new is coming to UNILAG. Be the first to know.")).toBeVisible();
  await expect(page.locator('a[href]:not([href^="#"])')).toHaveCount(0); // no way out to the rest of the site
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toHaveCount(0);
  const text = (await page.locator("body").innerText()).toLowerCase();
  for (const word of ["kampus trade", "campus plug", "marketplace", "buy", "sell"]) expect(text, word).not.toContain(word);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});

test("waitlist: sign up, repeat sign-up, bad input, honeypot, and the admin list with its source", async ({ page, browser }) => {
  const email = `wl.${Date.now()}@Example.com`;
  await page.goto("/waitlist?src=qr-test");
  await page.getByLabel("Name").fill("Ada Obi");
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByRole("button", { name: "Get in early" }).click();
  await expect(page.locator('p[role="alert"]')).toContainText("email address does not look right");

  await page.getByLabel("Email").fill(`  ${email}  `);
  await page.getByLabel(/Phone number/).fill("08031234567");
  await page.getByRole("button", { name: "Get in early" }).click();
  await expect(page.getByText("You're in. We'll reach out soon.")).toBeVisible();

  // The same email again looks exactly the same: success, no error.
  await page.goto("/waitlist?src=other");
  await page.getByLabel("Name").fill("Ada Again");
  await page.getByLabel("Email").fill(email.toUpperCase());
  await page.getByRole("button", { name: "Get in early" }).click();
  await expect(page.getByText("You're in. We'll reach out soon.")).toBeVisible();

  // A bot that fills the hidden field is told it worked, but is not saved.
  const botEmail = `bot.${Date.now()}@example.com`;
  await page.goto("/waitlist");
  await page.getByLabel("Name").fill("Bot");
  await page.getByLabel("Email").fill(botEmail);
  await page.locator('input[name="company_url"]').fill("http://spam.example", { force: true });
  await page.getByRole("button", { name: "Get in early" }).click();
  await expect(page.getByText("You're in. We'll reach out soon.")).toBeVisible();

  const admin = await browser.newPage();
  await loginAdmin(admin);
  await admin.goto("/admin/waitlist");
  await expect(admin.getByRole("heading", { name: "Waitlist" })).toBeVisible();
  const row = admin.getByRole("row", { name: new RegExp(email.toLowerCase().replace(/[.]/g, "\.")) });
  await expect(row.or(admin.getByRole("listitem").filter({ hasText: email.toLowerCase() })).first()).toBeVisible();
  await expect(admin.getByText(botEmail)).toHaveCount(0);
  await expect(admin.getByText("qr-test").and(admin.locator(":visible")).first()).toBeVisible(); // the page renders both a card list and a table; one is hidden at any width
  await expect(admin.getByRole("button", { name: "Export CSV" })).toBeVisible();
  await admin.close();
});

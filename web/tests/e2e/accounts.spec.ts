import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { loginAdmin, login, signup } from "./helpers";

test("guest is sent to sign in and returned afterwards", async ({ page }) => {
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount/);
  await login(page, "buyer1@example.com", "/account");
  await expect(page.getByRole("heading", { name: "My account", exact: true })).toBeVisible();
});

test("wrong password shows an inline error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("buyer1@example.com");
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
});

test("signup, email confirmation, onboarding and sign out", async ({ page }) => {
  await signup(page, "newbie");
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  await page.getByRole("button", { name: "Send a new code" }).click();
  const code = await page.getByTestId("dev-code").innerText();
  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("heading", { name: "Set up your campus" })).toBeVisible();
  await page.getByRole("radio", { name: "In a hostel" }).click();
  await page.getByLabel("Your hall").selectOption({ label: "Madam Tinubu Hall (MTH)" });
  await page.getByLabel("Your faculty (optional)").selectOption({ label: "Faculty of Engineering" });
  await page.getByRole("button", { name: "Food" }).click();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/account");
  await expect(page.getByText("Email confirmed")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login/);
});

test("password reset journey", async ({ page }) => {
  const email = await signup(page, "resetme");
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await page.getByRole("link", { name: "open the reset link" }).click();
  await page.getByLabel("New password", { exact: true }).fill("a-brand-new-pass");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a-brand-new-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("each role is blocked from other areas", async ({ page }) => {
  await login(page, "buyer1@example.com");
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/access-denied/);
  await page.goto("/seller");
  await expect(page).toHaveURL(/access-denied/);
});

test("admin signs in with a password and then an emailed code", async ({ page }) => {
  await loginAdmin(page);
  await expect(page).toHaveURL(/\/admin/);
  await expect(page.getByRole("heading", { name: "Admin overview" })).toBeVisible();
});

test("admin password alone does not open the admin area", async ({ page }) => {
  await login(page, "admin2@example.com");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);
});

for (const path of ["/login", "/signup", "/signup?as=buyer", "/signup?as=seller", "/forgot-password"]) {
  test(`accessibility: ${path}`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(results.violations).toEqual([]);
  });
}

test("password fields can be shown and hidden", async ({ page }) => {
  for (const path of ["/login", "/signup?as=seller"]) {
    await page.goto(path);
    const field = page.getByLabel("Password", { exact: true });
    await field.fill("my-secret-pass");
    await expect(field).toHaveAttribute("type", "password"); // hidden by default
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(field).toHaveAttribute("type", "text");
    await expect(page.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(field).toHaveAttribute("type", "password");
    await expect(field).toHaveValue("my-secret-pass"); // toggling never clears what was typed
  }
});

test("sign-up starts by asking buy or sell, and a buyer joins with just an emailed code", async ({ page }) => {
  await page.goto("/signup");
  await page.getByRole("link", { name: /I want to buy/ }).click();
  await expect(page.getByRole("heading", { name: "Create your buyer account" })).toBeVisible();
  const email = `quick.${Date.now()}@example.com`;
  await page.getByLabel("Your name").fill("Quick Buyer");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("6-digit code").fill(await page.getByTestId("dev-code").innerText());
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/$/);
  // Signed in is obvious: a greeting on home and the account marker in the header.
  await expect(page.getByRole("heading", { name: "Welcome back, Quick" })).toBeVisible();
  await page.goto("/account");
  await expect(page.getByText("Signed in as Quick Buyer")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Set a password (optional)" })).toBeVisible();

  // Next time they can sign in with a code too.
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sign out" }).click();
  await page.goto("/login");
  await page.getByRole("button", { name: "Email me a code instead" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await page.getByLabel("6-digit code").fill(await page.getByTestId("dev-code").innerText());
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: /signed in as Quick Buyer/ }).filter({ visible: true })).toBeVisible();
});

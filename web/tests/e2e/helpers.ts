import type { Page } from "@playwright/test";

export const PASSWORD = "Passw0rd!test";
export const API = "http://localhost:8100/api/v1";

export async function login(page: Page, email: string, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  // Wait for the session to be stored: either we leave /login, or the admin's emailed-code step appears.
  await Promise.race([
    page.waitForURL((u) => !u.pathname.startsWith("/login")),
    page.getByRole("heading", { name: "Check your email" }).waitFor(),
  ]);
}

export async function loginAdmin(page: Page, email = "admin1@example.com") {
  await login(page, email);
  // The test API shows the emailed code on the page (EXPOSE_DEV_CODES); a real admin reads it from their inbox.
  const code = (await page.getByTestId("dev-code").textContent())?.trim() ?? "";
  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

/** Create an account through the real signup UI with a unique email. */
export async function signup(page: Page, label: string) {
  const email = `${label}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@example.com`;
  await page.goto("/signup?as=seller&next=%2F");
  await page.getByLabel("Full name").fill("Test " + label);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Phone number").fill("08031234567");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/verify-email/);
  return email;
}

export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

/** Confirms the email address through the real UI after signup (the test sender shows the code on screen). */
export async function confirmEmail(page: Page) {
  await page.getByRole("button", { name: "Send a new code" }).click();
  await page.getByLabel("6-digit code").fill(await page.getByTestId("dev-code").innerText());
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.waitForURL(/onboarding/);
}

/** A brand new seller through the real UI: signup, email, shop. */
export async function newSeller(page: Page, shopName: string) {
  const email = await signup(page, "seller");
  await confirmEmail(page);
  await page.goto("/seller/start");
  await page.getByLabel("Shop name").fill(shopName);
  await page.getByLabel("About your shop").fill("Fresh bakes for UNILAG.");
  await page.getByLabel("Your hall or area").selectOption({ label: "Madam Tinubu Hall (MTH)" });
  await page.getByLabel(/I have read and accept/).check();
  await page.getByRole("button", { name: "Open shop" }).click();
  await page.waitForURL(/\/seller$/);
  return email;
}

/** Calls the API as the user signed in on this page (token comes from the page's storage). */
export async function apiAs(page: Page, method: "post" | "get" | "patch" | "put", path: string, data?: unknown) {
  const token = await page.evaluate(() => window.localStorage.getItem("cp_token"));
  const res = await page.request[method](`${API}${path}`, { data, headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status(), body: await res.json().catch(() => null) };
}

export async function otherRole(browser: import("@playwright/test").Browser, page: Page, email: string | "admin") {
  const ctx = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
  const p = await ctx.newPage();
  if (email === "admin") await loginAdmin(p);
  else await login(p, email);
  return { ctx, page: p };
}

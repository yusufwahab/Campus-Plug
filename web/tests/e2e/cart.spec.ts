import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("cart: add a product, review it, place the order and pay in test mode", async ({ page }) => {
  await login(page, "buyer1@example.com");
  await page.goto("/search?q=Meat%20pie");
  await page.getByRole("link", { name: /Meat pie box/ }).first().click();
  await page.getByRole("button", { name: "Add to cart" }).filter({ visible: true }).first().click();
  await expect(page.getByText("Added to your cart").first()).toBeVisible();

  await page.goto("/cart");
  await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
  await expect(page.getByText("Meat pie box").first()).toBeVisible();
  await page.getByRole("button", { name: /More Meat pie box/ }).click();
  await expect(page.getByText("2 items")).toBeVisible();
  await page.getByRole("button", { name: /Fewer Meat pie box/ }).click();

  await page.getByRole("button", { name: "Place orders and pay" }).click();
  await expect(page).toHaveURL(/\/checkout\/queue$/);
  await expect(page.getByRole("heading", { name: "Pay for your orders" })).toBeVisible();
  await page.getByRole("link", { name: "Pay", exact: true }).first().click();
  await expect(page).toHaveURL(/\/checkout\/CP-O-\d+$/);

  // The cart is empty once its orders exist.
  await page.goto("/cart");
  await expect(page.getByRole("heading", { name: "Your cart is empty" })).toBeVisible();
});

test("cart: a guest can fill a cart but is asked to sign in at checkout", async ({ page }) => {
  await page.goto("/search?q=Meat%20pie");
  await page.getByRole("link", { name: /Meat pie box/ }).first().click();
  await page.getByRole("button", { name: "Add to cart" }).filter({ visible: true }).first().click();
  await page.goto("/cart");
  await page.getByRole("button", { name: "Place orders and pay" }).click();
  await expect(page.getByRole("dialog", { name: "Sign in to continue" })).toBeVisible();
});

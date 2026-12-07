import { expect, test, type Page } from "@playwright/test";

/*
 * A ~3 minute promotional walkthrough in phone size, recorded as video.
 * Runs against the local build with demo data. Test-mode notices are hidden and the fake payment page is covered,
 * so the video shows the real flow the way a student would see it.
 */

const PASSWORD = "Passw0rd!test";

const STYLE = `
  p:has([data-testid="dev-code"]) { display: none !important; }
  #promo-cap { position: fixed; left: 16px; right: 16px; bottom: 104px; z-index: 2147483000; pointer-events: none;
    background: #1B3A2F; color: #fff; border-radius: 18px; padding: 14px 18px; box-shadow: 0 12px 30px rgba(0,0,0,.35);
    font-family: "Bricolage Grotesque Variable", system-ui, sans-serif; transition: opacity .35s, transform .35s; }
  #promo-cap b { display: block; color: #C8F45A; font-size: 20px; line-height: 1.2; }
  #promo-cap span { display: block; font-family: "DM Sans Variable", system-ui, sans-serif; font-size: 14px; opacity: .85; margin-top: 4px; }
  #promo-card { position: fixed; inset: 0; z-index: 2147483001; display: flex; flex-direction: column; justify-content: center; align-items: center;
    gap: 14px; padding: 32px; text-align: center; background: radial-gradient(circle at 50% 35%, rgba(200,244,90,.18), transparent 60%), #1B3A2F;
    color: #fff; font-family: "Bricolage Grotesque Variable", system-ui, sans-serif; }
  #promo-card img { width: 120px; height: 120px; border-radius: 28px; box-shadow: 0 18px 40px rgba(0,0,0,.45); }
  #promo-card h1 { font-size: 38px; line-height: 1.1; font-weight: 800; margin: 0; }
  #promo-card h1 em { font-style: normal; color: #C8F45A; }
  #promo-card p { font-family: "DM Sans Variable", system-ui, sans-serif; font-size: 18px; opacity: .85; margin: 0; }
`;

async function prepare(page: Page) {
  await page.addInitScript((css) => {
    const add = () => {
      if (document.getElementById("promo-style")) return;
      const s = document.createElement("style");
      s.id = "promo-style";
      s.textContent = css;
      document.head.appendChild(s);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add);
    else add();
  }, STYLE);
}

/** A short caption above the bottom bar. Pass null to clear it. */
async function caption(page: Page, title: string | null, sub = "", top = false) {
  await page.evaluate(
    ([t, s, high]) => {
      document.getElementById("promo-cap")?.remove();
      if (!t) return;
      const el = document.createElement("div");
      el.id = "promo-cap";
      el.innerHTML = `<b></b>${s ? "<span></span>" : ""}`;
      el.querySelector("b")!.textContent = t;
      if (s) el.querySelector("span")!.textContent = s;
      if (high) Object.assign(el.style, { top: "128px", bottom: "auto" });
      document.body.appendChild(el);
    },
    [title, sub, top] as const,
  );
}

/** A full-screen title card. */
async function card(page: Page, title: string, sub: string, ms: number) {
  await page.evaluate(
    ([t, s]) => {
      document.getElementById("promo-card")?.remove();
      const el = document.createElement("div");
      el.id = "promo-card";
      el.innerHTML = `<img src="/icons/icon-512.png" alt=""><h1></h1><p></p>`;
      el.querySelector("h1")!.innerHTML = t;
      el.querySelector("p")!.textContent = s;
      document.body.appendChild(el);
    },
    [title, sub] as const,
  );
  await page.waitForTimeout(ms * PACE);
  await page.evaluate(() => document.getElementById("promo-card")?.remove());
}

/** A title card that stays until the next page load. */
async function cover(page: Page, title: string, sub: string) {
  await page.evaluate(
    ([t, s]) => {
      const el = document.createElement("div");
      el.id = "promo-card";
      el.innerHTML = `<img src="/icons/icon-512.png" alt=""><h1></h1><p></p>`;
      el.querySelector("h1")!.innerHTML = t;
      el.querySelector("p")!.textContent = s;
      document.body.appendChild(el);
    },
    [title, sub] as const,
  );
}

// Every hold is stretched by this much so the whole video runs about three minutes.
const PACE = 1.4;
const pause = (page: Page, ms: number) => page.waitForTimeout(ms * PACE);

const API = "http://localhost:8100/api/v1";

/** Two paid bookings from a demo buyer, so the seller's Bookings page has something to show. */
async function seedBookings(page: Page) {
  const r = page.request;
  const token = (await (await r.post(`${API}/auth/login`, { data: { email: "buyer2@example.com", password: PASSWORD } })).json()).token;
  const headers = { Authorization: `Bearer ${token}` };
  const listing = (await (await r.get(`${API}/listings`, { params: { q: "Logo and flyer" } })).json()).items[0].public_id;
  const days = (await (await r.get(`${API}/listings/${listing}/availability`)).json()).days;
  for (const [d, s] of [[1, 2], [2, 6]]) {
    const at = days[d].slots[s].at;
    const order = await (await r.post(`${API}/orders`, { headers, data: { listing_id: listing, booking_at: at, booking_place: "buyer" } })).json();
    const ref = (await (await r.post(`${API}/orders/${order.public_id}/pay`, { headers })).json()).reference;
    await r.post(`${API}/payments/local/complete`, { headers, data: { reference: ref, outcome: "success" } });
  }
}

async function scrollSlowly(page: Page, distance: number, steps = 20) {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, distance / steps);
    await page.waitForTimeout(60);
  }
}

async function type(page: Page, label: string | RegExp, text: string, scope = page.locator("body")) {
  await scope.getByLabel(label).pressSequentially(text, { delay: 45 });
}

test("buyer journey", async ({ page }) => {
  await prepare(page);
  // A brand-new visitor.
  await page.goto("/");
  await card(page, "Kampus <em>Trade</em>", "UNILAG's own marketplace", 3500);

  // 1. The intro
  const intro = page.getByRole("dialog", { name: "Welcome to Kampus Trade" });
  await expect(intro).toBeVisible();
  await pause(page, 2600);
  for (let i = 0; i < 5; i++) {
    await intro.getByRole("button", { name: "Next" }).click();
    await pause(page, 2600);
  }
  await intro.getByRole("button", { name: "Start exploring" }).click();

  // 2. Home
  await pause(page, 600);
  await caption(page, "Everything on campus", "Food, fashion, gadgets and services from students near you");
  await pause(page, 2500);
  await scrollSlowly(page, 900);
  await pause(page, 1800);
  await scrollSlowly(page, -900);
  await caption(page, null);

  // 3. Search and a listing (on phones the search box opens from the search icon in the top bar)
  await page.getByRole("button", { name: "Search", exact: true }).filter({ visible: true }).first().click();
  const search = page.getByLabel("Search products, services and sellers").filter({ visible: true }).first();
  await search.click();
  await search.pressSequentially("Meat pie", { delay: 90 });
  await page.keyboard.press("Enter");
  await caption(page, "Find it fast", "Search by name, category or hall");
  await pause(page, 2200);
  await page.getByRole("link", { name: /Meat pie box/ }).first().click();
  await expect(page.getByRole("heading", { name: /Meat pie box/ })).toBeVisible();
  await caption(page, "Verified sellers", "Clear prices, photos and where to pick up");
  await pause(page, 2500);
  await scrollSlowly(page, 500);
  await pause(page, 1500);
  await scrollSlowly(page, -500);

  // 4. Cart and a quick account
  await caption(page, null);
  await page.getByRole("button", { name: "Add to cart" }).filter({ visible: true }).first().click();
  await pause(page, 1800);
  await page.goto("/cart");
  await caption(page, "One cart, many sellers", "Each seller's items become their own protected order");
  await pause(page, 3000);
  await caption(page, null);
  await page.getByRole("button", { name: "Place orders and pay" }).click();
  const dialog = page.getByRole("dialog", { name: "Sign in to continue" });
  await expect(dialog).toBeVisible();
  await caption(page, "No password needed", "Just your name, email and a code");
  await pause(page, 1200);
  await type(page, "Your name", "Ada Obi", dialog);
  await type(page, "Email", `ada.${Date.now()}@example.com`, dialog);
  await dialog.getByRole("button", { name: "Continue with email" }).click();
  const code = (await dialog.getByTestId("dev-code").textContent())!.trim();
  await pause(page, 800);
  await dialog.getByLabel("6-digit code").pressSequentially(code, { delay: 120 });
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/checkout\/queue/);
  await caption(page, null);

  // 5. Pay, protected
  await pause(page, 1500);
  await page.getByRole("link", { name: /^Pay/ }).first().click();
  await expect(page).toHaveURL(/\/checkout\/CP-O-\d+$/);
  await caption(page, "Pay safely", "Your money is held until you confirm you got it");
  await pause(page, 2800);
  await caption(page, null);
  const pay = page.getByRole("button", { name: /^Pay ₦/ }).first();
  const label = (await pay.textContent())!.trim();
  await pay.click();
  await page.getByRole("dialog").getByRole("button", { name: label }).click();
  await page.waitForURL(/checkout\/local/);
  // The local test payment page stands in for the payment provider; keep it covered and press its button underneath.
  await cover(page, "Secure <em>checkout</em>", "Card, bank transfer or USSD");
  await pause(page, 2500);
  await page.getByRole("button", { name: "Simulate successful payment" }).dispatchEvent("click");
  await expect(page.getByRole("heading", { name: "Payment received" })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await caption(page, "Payment received", "Released to the seller only after you confirm");
  await pause(page, 3500);
  await caption(page, null);

  // 6. Book a service
  await page.goto("/search?q=Logo%20and%20flyer");
  await page.getByRole("link", { name: /Logo and flyer design/ }).first().click();
  await caption(page, "Book services too", "Hair, laundry, tutoring, design and more");
  await pause(page, 2500);
  await caption(page, null);
  await page.getByRole("button", { name: "Book now" }).filter({ visible: true }).first().click();
  const book = page.getByRole("dialog", { name: "Book this service" });
  await caption(page, "Pick a free time", "No double-booking, ever");
  await pause(page, 1500);
  await book.getByRole("radiogroup", { name: "Day" }).getByRole("radio").nth(1).click();
  await pause(page, 900);
  await book.getByRole("radio", { name: "2:00 PM", exact: true }).click();
  await pause(page, 1200);
  await book.getByRole("button", { name: "Next" }).click();
  await caption(page, "Choose where", "Their place, your hall, or anywhere on campus");
  await pause(page, 1200);
  await book.getByLabel("Somewhere else on campus").check();
  await type(page, "Where on campus?", "Faculty of Science", book);
  await pause(page, 900);
  await book.getByRole("button", { name: "Next" }).click();
  await caption(page, "Check and pay", "A deposit or the full price, held safely");
  await pause(page, 3500);
  await page.keyboard.press("Escape");
  await caption(page, null);

  // 7. Chat
  await page.getByRole("button", { name: "Message seller" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/messages\/\d+/);
  await caption(page, "Chat first", "One-tap replies, and your number stays private", true);
  await pause(page, 2000);
  await page.getByRole("group", { name: "Quick replies" }).getByRole("button").first().click();
  await pause(page, 1500);
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Is this still available?").first()).toBeVisible();
  await pause(page, 2500);
  await caption(page, null);

  // 8. Signed in: your own space
  await page.goto("/");
  await caption(page, "Your campus, your space", "Orders, messages and cart at a glance");
  await pause(page, 3500);
  await page.goto("/account");
  await pause(page, 1000);
  await scrollSlowly(page, 300);
  await pause(page, 2500);
  await caption(page, null);
});

test("seller journey", async ({ page }) => {
  await prepare(page);
  await seedBookings(page);
  await page.goto("/login");
  await cover(page, "Got something?<br><em>Trade it.</em>", "Sell products or services to your campus");
  await page.getByLabel("Email").fill("seller.verified@example.com");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Password", { exact: true }).press("Enter");
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await pause(page, 1500);
  await page.goto("/seller");
  await card(page, "Got something?<br><em>Trade it.</em>", "Sell products or services to your campus", 1500);
  await caption(page, "Your shop, on your phone", "Sales, orders and earnings in one place");
  await pause(page, 3000);
  await scrollSlowly(page, 600);
  await pause(page, 1500);
  await caption(page, null);

  await page.goto("/seller/listings/new");
  await caption(page, "List in minutes", "Photos, price and you are live");
  await pause(page, 1500);
  await type(page, "Title", "Phone screen repair");
  await pause(page, 600);
  await page.getByText("Service", { exact: true }).click();
  await pause(page, 1200);
  await caption(page, "Set your hours once", "Buyers only see times you are free");
  await page.getByRole("button", { name: "Weekdays 4–9 PM" }).scrollIntoViewIfNeeded();
  await pause(page, 800);
  await page.getByRole("button", { name: "Weekdays 4–9 PM" }).click();
  await pause(page, 2500);
  await caption(page, null);

  await page.goto("/seller/bookings");
  await caption(page, "Your bookings, by day", "Reminders go out before every booking");
  await pause(page, 3500);
  await page.goto("/seller/orders");
  await caption(page, "Get paid safely", "Accept, deliver, and the money comes to your bank");
  await pause(page, 3500);
  await caption(page, null);

  await card(page, "Kampus <em>Trade</em>", "Your campus, one tap away.", 4500);
});

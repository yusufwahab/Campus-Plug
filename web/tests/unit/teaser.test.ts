import { isTeaserOn, teaserRewrite } from "@/lib/teaser";

describe("teaser mode", () => {
  it("is on only for explicit values", () => {
    expect(["1", "true", "TRUE", " on "].every((v) => isTeaserOn(v))).toBe(true);
    expect([undefined, "", "0", "false", "off"].some((v) => isTeaserOn(v))).toBe(false);
  });

  it("shows the waitlist for the home page and every public page", () => {
    for (const path of ["/", "/search", "/listing/CP-P-1", "/shop/kemis-corner", "/signup", "/cart", "/sitemap.xml", "/manifest.webmanifest", "/terms"]) {
      expect(teaserRewrite(path), path).toBe("/waitlist");
    }
  });

  it("leaves the waitlist, sign-in, admin and the files they need alone", () => {
    for (const path of ["/waitlist", "/waitlist/icon.svg", "/admin", "/admin/waitlist", "/login", "/forgot-password", "/icons/icon-192.png", "/brand/icon-96.png", "/sw.js"]) {
      expect(teaserRewrite(path), path).toBeNull();
    }
  });

  it("does not open paths that merely start with an allowed word", () => {
    expect(teaserRewrite("/administrator")).toBe("/waitlist");
    expect(teaserRewrite("/login-help")).toBe("/waitlist");
  });
});

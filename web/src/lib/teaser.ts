/**
 * Pre-launch teaser mode. While `TEASER_MODE` is on, anyone who opens the site (the home page or any other address) sees
 * the waitlist page instead, with the address bar left as it was. Only a few things stay reachable: the waitlist itself,
 * the files it needs, and the sign-in and admin pages, so the team can still get in. Turn it off to launch.
 */
const OPEN_PREFIXES = ["/waitlist", "/admin", "/login", "/forgot-password", "/reset-password", "/unsubscribe", "/access-denied", "/icons/", "/brand/"];
const OPEN_FILES = ["/sw.js", "/favicon.ico"];

export function isTeaserOn(value: string | undefined): boolean {
  return ["1", "true", "on", "yes"].includes((value ?? "").trim().toLowerCase());
}

/** The path to show instead of `pathname`, or null when the request should go through untouched. */
export function teaserRewrite(pathname: string): string | null {
  if (OPEN_FILES.includes(pathname)) return null;
  if (OPEN_PREFIXES.some((p) => pathname === p || (p.endsWith("/") ? pathname.startsWith(p) : pathname.startsWith(`${p}/`)))) return null;
  return "/waitlist";
}

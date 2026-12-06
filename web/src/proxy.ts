import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isTeaserOn, teaserRewrite } from "@/lib/teaser";

export function proxy(request: NextRequest) {
  if (!isTeaserOn(process.env.TEASER_MODE)) return NextResponse.next();
  const target = teaserRewrite(request.nextUrl.pathname);
  if (!target) return NextResponse.next();
  const url = request.nextUrl.clone(); // keeps the query, so ?src= still reaches the waitlist page
  url.pathname = target;
  return NextResponse.rewrite(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };

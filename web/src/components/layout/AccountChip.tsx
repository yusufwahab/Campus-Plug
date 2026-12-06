"use client";
import Link from "next/link";
import type { User } from "@/lib/types";

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

/** The signed-in marker: initials in a circle, plus the first name where there is room. */
export function AccountChip({ user, showName = true }: { user: User; showName?: boolean }) {
  return (
    <Link
      href="/account"
      aria-label={`Your account, signed in as ${user.full_name}`}
      className="inline-flex min-h-11 items-center gap-2 rounded-full py-1 pl-1 pr-1 hover:bg-white data-[name=true]:pr-3"
      data-name={showName}
    >
      <span className="grid size-9 place-items-center rounded-full bg-forest text-xs font-bold text-lime">{initials(user.full_name)}</span>
      {showName && <span className="max-w-24 truncate text-sm font-semibold">{firstName(user.full_name)}</span>}
    </Link>
  );
}

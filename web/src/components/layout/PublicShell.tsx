"use client";
import { Search, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { useMe } from "@/lib/auth";
import { publicDesktopLinks, publicMobileNav } from "@/lib/nav";
import { BottomNav } from "./BottomNav";
import { LocationSelector } from "./LocationSelector";
import { AccountChip } from "./AccountChip";
import { CartLink } from "./CartLink";
import { NotificationBell } from "./NotificationBell";
import { AnnouncementBanner } from "./AnnouncementBanner";
import { InstallPrompt } from "./InstallPrompt";

function SearchBox({ className }: { className?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const id = useId(); // the desktop and phone search boxes are both on the page, so each needs its own id
  return (
    <form
      role="search"
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        router.push(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : "/search");
      }}
    >
      <label htmlFor={id} className="sr-only">
        Search products, services and sellers
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          id={id}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search products, services, sellers or CP-P-48213"
          className="min-h-11 w-full rounded-full border border-line bg-white pl-11 pr-4 text-sm"
        />
      </div>
    </form>
  );
}

export function PublicShell({ children, installPrompt = true }: { children: ReactNode; installPrompt?: boolean }) {
  const me = useMe();
  const isAdmin = me.data?.role === "admin" || me.data?.role === "super_admin";
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-ground/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2 md:px-6">
          <Logo compact />
          <SearchBox className="hidden flex-1 md:block" />
          <div className="hidden md:block">
            <LocationSelector />
          </div>
          <nav aria-label="Main" className="ml-auto hidden items-center gap-1 md:flex">
            {publicDesktopLinks.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} aria-label={label} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold hover:bg-white">
                <Icon className="size-5 lg:hidden" aria-hidden="true" />
                <span className="hidden lg:inline">{label}</span>
              </Link>
            ))}
            <CartLink />
            {me.data ? (
              <>
                <NotificationBell />
                {isAdmin ? (
                  <Button href="/admin">
                    <ShieldCheck className="size-4" aria-hidden="true" />
                    Admin
                  </Button>
                ) : (
                  <Button href="/seller/start" variant="secondary">
                    Sell
                  </Button>
                )}
                <AccountChip user={me.data} />
              </>
            ) : (
              !me.isPending && (
                <>
                  <Link href="/login" className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold hover:bg-white">
                    Sign in
                  </Link>
                  <Button href="/signup">Join free</Button>
                </>
              )
            )}
          </nav>
          <div className="ml-auto flex items-center gap-1 md:hidden">
            <LocationSelector />
            <CartLink />
            {me.data ? (
              <AccountChip user={me.data} showName={false} />
            ) : (
              !me.isPending && (
                <Link href="/login" className="inline-flex min-h-11 items-center rounded-full px-2 text-sm font-semibold">
                  Sign in
                </Link>
              )
            )}
          </div>
        </div>
        <div className="px-4 pb-2 md:hidden">
          <SearchBox />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pb-28 pt-4 md:px-6 md:pb-10">
        <AnnouncementBanner />
        {children}
      </main>
      {installPrompt && <InstallPrompt />}
      <BottomNav items={publicMobileNav} label="Mobile" />
    </div>
  );
}

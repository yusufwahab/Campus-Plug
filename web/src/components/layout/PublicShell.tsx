"use client";
import { Search, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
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

function SearchBox({ className, autoFocus = false, onDone }: { className?: string; autoFocus?: boolean; onDone?: () => void }) {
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
        onDone?.();
      }}
    >
      <label htmlFor={id} className="sr-only">
        Search products, services and sellers
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          id={id}
          type="search"
          enterKeyHint="search"
          autoFocus={autoFocus}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search products, services, sellers or CP-P-48213"
          className="min-h-11 w-full rounded-full border border-line bg-white pl-11 pr-4 text-sm"
        />
      </div>
    </form>
  );
}

/**
 * Phone search: a search icon in the top bar opens a panel that slides down under the header,
 * holding the search box (focused, so the keyboard comes up) and the location choice.
 * This keeps the phone top bar to one short row: logo, search, cart, account.
 */
function PhoneSearch() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [openedOn, setOpenedOn] = useState(pathname);
  if (open && pathname !== openedOn) {
    // Moving to another page closes the panel.
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpenedOn(pathname);
          setOpen((v) => !v);
        }}
        aria-label={open ? "Close search" : "Search"}
        aria-expanded={open}
        aria-controls="phone-search"
        className="grid size-11 place-items-center rounded-full hover:bg-white"
      >
        {open ? <X className="size-5" aria-hidden="true" /> : <Search className="size-5" aria-hidden="true" />}
      </button>
      {open && (
        <>
          {/* The header uses backdrop-blur, which pins `fixed` children to the header, so the dimmed backdrop is absolute and screen-tall instead. */}
          <button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="absolute inset-x-0 top-full h-dvh cursor-default bg-ink/20"
          />
          <div
            id="phone-search"
            className="absolute inset-x-0 top-full space-y-3 border-b border-line bg-ground px-4 pb-4 pt-3 shadow-lg animate-[introIn_.18s_ease-out]"
          >
            <SearchBox autoFocus onDone={() => setOpen(false)} />
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted">Showing listings near</span>
              <LocationSelector />
            </div>
          </div>
        </>
      )}
    </>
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
          <div className="ml-auto flex shrink-0 items-center gap-0.5 md:hidden">
            <PhoneSearch />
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

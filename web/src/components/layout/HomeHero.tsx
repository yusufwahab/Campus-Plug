"use client";
import { BadgeCheck, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/Button";
import { useMe } from "@/lib/auth";

/** A small, decorative picture of the product: a listing, a chat and protected payment around the app icon. Laptops and wider only. */
function HeroArt() {
  return (
    <div aria-hidden="true" className="relative mx-auto hidden h-80 w-full max-w-md lg:block">
      <div className="absolute inset-0 rounded-full bg-lime/15 blur-3xl" />
      <Image src="/icons/icon-512.png" alt="" width={512} height={512} priority className="absolute left-1/2 top-1/2 size-52 -translate-x-1/2 -translate-y-1/2 rotate-3 rounded-[2.75rem] shadow-2xl shadow-black/40 ring-1 ring-white/15" />
      <div className="absolute left-0 top-4 w-56 -rotate-3 rounded-2xl bg-white p-3 text-ink shadow-xl">
        <p className="text-sm font-bold">Jollof rice and chicken</p>
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="font-heading text-lg font-extrabold">₦2,500</p>
          <span className="inline-flex items-center gap-1 rounded-full bg-verified-bg px-2 py-0.5 text-[11px] font-bold text-verified-fg">
            <BadgeCheck className="size-3.5" /> Verified
          </span>
        </div>
      </div>
      <div className="absolute right-0 top-14 max-w-48 rounded-2xl rounded-br-sm bg-lime px-4 py-2.5 text-sm font-semibold text-ink shadow-xl">Is this still available?</div>
      <div className="absolute bottom-3 right-4 flex w-60 items-center gap-3 rounded-2xl bg-white p-3 text-ink shadow-xl">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-verified-bg text-forest">
          <ShieldCheck className="size-5" />
        </span>
        <p className="text-xs leading-snug">
          <span className="block text-sm font-bold">Payment protected</span>
          Held until you confirm
        </p>
      </div>
    </div>
  );
}

/** One clear message and one clear next step. Guests are asked to join; signed-in users are pointed at selling. */
export function HomeHero() {
  const me = useMe();
  const signedIn = !!me.data;
  return (
    <section className="grid items-center gap-8 overflow-hidden rounded-card bg-forest px-6 py-8 text-white md:px-12 md:py-14 lg:grid-cols-[1.15fr_0.85fr]">
      <div>
        <h1 className="max-w-2xl text-3xl font-extrabold leading-tight md:text-5xl">Buy and sell on your campus, safely.</h1>
        <p className="mt-3 max-w-xl text-white/80">Food, fashion, gadgets and services from students near you. Chat, pay with protection, and review.</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button href="/search">Browse listings</Button>
          {signedIn ? (
            <Button href="/seller/start" variant="tertiary" className="border-white text-white hover:bg-white/10">
              Start selling
            </Button>
          ) : (
            <Button href="/signup" variant="tertiary" className="border-white text-white hover:bg-white/10">
              Create an account
            </Button>
          )}
        </div>
      </div>
      <HeroArt />
    </section>
  );
}

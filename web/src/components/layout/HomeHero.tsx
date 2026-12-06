"use client";
import { Button } from "@/components/ui/Button";
import { useMe } from "@/lib/auth";

/** One clear message and one clear next step. Guests are asked to join; signed-in users are pointed at selling. */
export function HomeHero() {
  const me = useMe();
  const signedIn = !!me.data;
  return (
    <section className="rounded-card bg-forest px-6 py-8 text-white md:px-12 md:py-14">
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
    </section>
  );
}

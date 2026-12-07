"use client";
import { ArrowRight, BadgeCheck, CalendarClock, MessageCircle, Search, ShieldCheck, Store } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

const SEEN_KEY = "cp_intro_seen";

// Read once on the client. The server (and the first paint) assume "seen", so nothing flashes for returning visitors.
const subscribe = () => () => {};
const needsIntro = () => !window.localStorage.getItem(SEEN_KEY) && !window.localStorage.getItem("cp_token");

function greeting(): string {
  const hour = (new Date().getUTCHours() + 1) % 24; // campus (Lagos) time
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function Rings({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid size-72 place-items-center">
      <span className="absolute inset-0 rounded-full border border-lime/20" />
      <span className="absolute inset-8 rounded-full border border-lime/35" />
      {children}
    </div>
  );
}

function Chip({ children, tone = "dark", className = "" }: { children: ReactNode; tone?: "lime" | "dark"; className?: string }) {
  return (
    <span className={`absolute rounded-full px-4 py-2 text-sm font-bold shadow-lg ${tone === "lime" ? "bg-lime text-ink" : "border border-lime/60 bg-forest text-white"} ${className}`}>
      {children}
    </span>
  );
}

type Slide = { art: ReactNode; kicker?: string; title: ReactNode; body: string };

function slides(): Slide[] {
  return [
    {
      kicker: `${greeting()},`,
      art: (
        <Rings>
          <Image src="/icons/icon-512.png" alt="" width={512} height={512} priority className="size-40 rounded-[2.25rem] shadow-2xl shadow-black/50" />
        </Rings>
      ),
      title: <>Welcome to Kampus Trade.</>,
      body: "UNILAG's own marketplace. Buy, sell and book services from students around you.",
    },
    {
      art: (
        <div className="relative h-72 w-full max-w-sm">
          <Chip tone="lime" className="left-2 top-4 -rotate-6">Food</Chip>
          <Chip className="right-4 top-2 rotate-6">Fashion</Chip>
          <Chip className="left-0 top-20 -rotate-3">Phone repair</Chip>
          <Chip tone="lime" className="right-0 top-20 rotate-3">Gadgets</Chip>
          <div className="absolute inset-x-4 top-36 flex items-center gap-3 rounded-2xl bg-ground px-4 py-4 text-muted shadow-2xl">
            <Search className="size-5 text-ink" aria-hidden="true" /> What do you need?
          </div>
          <Chip className="bottom-6 left-4 rotate-3">Hair</Chip>
          <Chip tone="lime" className="bottom-10 right-6 -rotate-3">Tutoring</Chip>
          <Chip className="bottom-0 left-1/3 -rotate-2">Laundry</Chip>
        </div>
      ),
      title: <>Whatever you need, someone on campus has it.</>,
      body: "Food, fashion, gadgets and services from verified students, sorted by your hall.",
    },
    {
      art: (
        <div className="w-full max-w-sm rounded-2xl bg-ground p-4 text-ink shadow-2xl">
          <p className="flex items-center gap-2 text-sm font-bold">
            <CalendarClock className="size-4 text-forest" aria-hidden="true" /> Hair braiding · Book a time
          </p>
          <div className="mt-3 flex gap-2">
            {[["Mon", "8"], ["Tue", "9"], ["Wed", "10"], ["Thu", "11"]].map(([d, n], i) => (
              <span key={d} className={`flex w-14 flex-col items-center rounded-xl border-2 py-1.5 text-xs ${i === 1 ? "border-ink bg-lime/50" : "border-line bg-white"}`}>
                <span className="text-muted">{d}</span>
                <span className="font-heading text-lg font-extrabold">{n}</span>
              </span>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-sm font-semibold">
            {["10:00 AM", "1:00 PM", "4:00 PM"].map((t, i) => (
              <span key={t} className={`rounded-xl border-2 py-2 text-center ${i === 2 ? "border-ink bg-lime/50" : "border-line bg-white"}`}>{t}</span>
            ))}
          </div>
        </div>
      ),
      title: <>Book a service in three taps.</>,
      body: "Pick a free time, choose where, and pay a deposit. No double-booking, and reminders before it starts.",
    },
    {
      art: (
        <div className="w-full max-w-sm space-y-4">
          <p className="w-fit rounded-2xl rounded-bl-sm bg-white/15 px-4 py-3 text-white">Is it still available?</p>
          <p className="ml-auto w-fit rounded-2xl rounded-br-sm bg-lime px-4 py-3 font-semibold text-ink">Yes! Pay on the app.</p>
          <div className="rounded-2xl bg-ground p-4 text-ink shadow-2xl">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-xl bg-forest text-lime"><ShieldCheck className="size-6" aria-hidden="true" /></span>
              <div>
                <p className="font-heading text-lg font-extrabold">Payment held safely</p>
                <p className="text-sm text-muted">Released when you confirm</p>
              </div>
            </div>
            <div className="mt-3 h-2 rounded-full bg-line"><div className="h-2 w-3/5 rounded-full bg-forest" /></div>
          </div>
        </div>
      ),
      title: <>Chat first. Pay safely.</>,
      body: "Ask the seller anything. Your money is held until you confirm you got what you paid for.",
    },
    {
      art: (
        <div className="relative w-64 rotate-[-3deg] overflow-hidden rounded-2xl bg-ground text-ink shadow-2xl">
          <div className="grid h-36 place-items-center bg-[#9bd8a8]"><Store className="size-12 text-forest" aria-hidden="true" /></div>
          <div className="p-4">
            <p className="font-heading text-lg font-extrabold">Thrifted denim jacket</p>
            <p className="font-heading text-xl font-extrabold text-forest">₦8,500</p>
            <p className="mt-1 flex items-center gap-1 text-sm font-semibold"><BadgeCheck className="size-4 text-forest" aria-hidden="true" /> Verified seller</p>
          </div>
          <span className="absolute right-3 top-3 rotate-6 rounded-full bg-lime px-3 py-1 text-sm font-extrabold">Posted!</span>
        </div>
      ),
      title: (
        <>
          Got something? <span className="text-lime">Trade it.</span>
        </>
      ),
      body: "Sellers list products or services in minutes, chat with buyers and get paid to their bank. Get verified for a badge buyers trust.",
    },
    {
      art: (
        <Rings>
          <span className="grid size-36 place-items-center rounded-full bg-lime text-ink shadow-[0_10px_0_#9fcf3a]">
            <MessageCircle className="size-14" aria-hidden="true" />
          </span>
        </Rings>
      ),
      title: <>You&apos;re in.</>,
      body: "Browse as a guest. You only make a quick account when you buy, book or sell.",
    },
  ];
}

/**
 * A short welcome the first time someone opens the home page, before the marketplace itself.
 * Shown once per browser, never to signed-in people, and always skippable.
 */
export function Intro() {
  const show = useSyncExternalStore(subscribe, needsIntro, () => false);
  const [closed, setClosed] = useState(false);
  const [i, setI] = useState(0);
  const [list] = useState(slides);
  const nextRef = useRef<HTMLButtonElement>(null);
  const touch = useRef<number | null>(null);
  const open = show && !closed;
  const last = i === list.length - 1;

  const close = useCallback(() => {
    window.localStorage.setItem(SEEN_KEY, "1");
    setClosed(true);
  }, []);
  const go = useCallback((n: number) => setI(Math.max(0, Math.min(list.length - 1, n))), [list.length]);

  useEffect(() => {
    if (!open) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    nextRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") setI((n) => Math.min(list.length - 1, n + 1));
      if (e.key === "ArrowLeft") setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close, list.length]);

  if (!open) return null;
  const s = list[i];
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Kampus Trade"
      className="fixed inset-0 z-[60] overflow-y-auto bg-forest text-white"
      style={{ backgroundImage: "radial-gradient(circle at 50% 35%, rgba(200,244,90,0.14), transparent 60%)" }}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 50) go(i + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      <div className="mx-auto flex min-h-full max-w-lg flex-col px-6 pb-8 pt-5">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 font-heading text-lg font-extrabold">
            <Image src="/brand/icon-96.png" alt="" width={36} height={36} className="rounded-[9px]" />
            Kampus <span className="text-lime">Trade</span>
          </p>
          {!last && (
            <button type="button" onClick={close} className="min-h-11 px-2 font-semibold text-white/80 hover:text-white">
              Skip
            </button>
          )}
        </div>

        <div key={i} className="flex flex-1 flex-col motion-safe:animate-[introIn_300ms_ease-out]">
          <div aria-hidden="true" className="flex min-h-80 flex-1 items-center justify-center py-6">
            {s.art}
          </div>
          <div aria-live="polite">
            {s.kicker && <p className="text-sm font-bold uppercase tracking-[0.2em] text-lime">{s.kicker}</p>}
            <h2 className="mt-2 text-4xl font-extrabold leading-tight md:text-5xl">{s.title}</h2>
            <p className="mt-3 text-lg text-white/80">{s.body}</p>
          </div>
        </div>

        {last ? (
          <div className="mt-8 space-y-3">
            <Dots count={list.length} at={i} go={go} />
            <button ref={nextRef} type="button" onClick={close} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-lime text-lg font-extrabold text-ink shadow-[0_5px_0_#9fcf3a]">
              Start exploring <ArrowRight className="size-5" aria-hidden="true" />
            </button>
            <Link href="/signup?as=seller" onClick={close} className="flex min-h-12 w-full items-center justify-center rounded-full border-2 border-white/60 font-bold hover:bg-white/10">
              I want to sell
            </Link>
          </div>
        ) : (
          <div className="mt-8 flex items-center justify-between">
            <Dots count={list.length} at={i} go={go} />
            <button ref={nextRef} type="button" aria-label="Next" onClick={() => go(i + 1)} className="grid size-16 place-items-center rounded-full bg-lime text-ink shadow-[0_5px_0_#9fcf3a]">
              <ArrowRight className="size-6" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Dots({ count, at, go }: { count: number; at: number; go: (n: number) => void }) {
  return (
    <div className="flex items-center justify-center gap-1">
      {Array.from({ length: count }, (_, n) => (
        <button key={n} type="button" onClick={() => go(n)} aria-label={`Slide ${n + 1} of ${count}`} aria-current={n === at ? "step" : undefined} className="grid min-h-11 min-w-6 place-items-center">
          <span className={`block h-2 rounded-full transition-all ${n === at ? "w-8 bg-lime" : "w-2 bg-white/40"}`} />
        </button>
      ))}
    </div>
  );
}

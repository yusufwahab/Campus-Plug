"use client";
import { useActionState } from "react";
import { joinWaitlist } from "./actions";
import type { WaitlistState } from "./actions";

const field =
  "min-h-12 w-full rounded-xl border border-[#F4F6F1]/25 bg-[#F4F6F1]/10 px-4 text-base text-[#F4F6F1] placeholder:text-[#F4F6F1]/55 " +
  "focus:border-[#C8F45A] focus:outline-none focus:ring-2 focus:ring-[#C8F45A]/60";

export function WaitlistForm({ source }: { source: string }) {
  const [state, action, pending] = useActionState<WaitlistState, FormData>(joinWaitlist, { status: "idle" });

  if (state.status === "done") {
    return (
      <p role="status" className="text-2xl font-extrabold leading-snug md:text-3xl">
        You&apos;re in. We&apos;ll reach out soon.
      </p>
    );
  }

  return (
    <form action={action} className="space-y-4 text-left" noValidate>
      <input type="hidden" name="src" value={source} />
      {/* Honeypot: hidden from people and from screen readers; only bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] top-0 h-0 w-0 overflow-hidden">
        <label>
          Leave this empty
          <input type="text" name="company_url" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="wl-name" className="text-sm font-semibold">
          Name
        </label>
        <input id="wl-name" name="name" required autoComplete="name" defaultValue={state.values?.name} className={field} placeholder="Your name" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="wl-email" className="text-sm font-semibold">
          Email
        </label>
        <input id="wl-email" name="email" type="email" required autoComplete="email" defaultValue={state.values?.email} className={field} placeholder="you@example.com" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="wl-phone" className="text-sm font-semibold">
          Phone number <span className="font-normal text-[#F4F6F1]/70">(optional)</span>
        </label>
        <input id="wl-phone" name="phone" type="tel" autoComplete="tel" defaultValue={state.values?.phone} className={field} placeholder="0803 123 4567" />
      </div>

      {state.status === "error" && (
        <p role="alert" className="rounded-xl bg-[#F4F6F1] px-4 py-3 text-sm font-semibold text-[#8f2a14]">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 w-full rounded-full bg-[#C8F45A] px-6 text-base font-extrabold text-[#1B3A2F] transition hover:brightness-95 active:scale-[0.98] disabled:opacity-60"
      >
        {pending ? "Just a second…" : "Get in early"}
      </button>
    </form>
  );
}

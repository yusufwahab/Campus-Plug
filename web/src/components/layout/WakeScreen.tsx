"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { API_ORIGIN } from "@/lib/api";

const SHOW_AFTER_MS = 3_000;
const RETRY_MS = 3_000;
const ATTEMPT_LIMIT_MS = 30_000;
const SLEEPS_AFTER_MS = 14 * 60_000; // a tab left alone this long may find the server asleep again

function message(seconds: number): string {
  if (seconds < 10) return "Waking up the market… this happens after a quiet spell.";
  if (seconds < 25) return "Setting out the stalls. About 30 seconds to go.";
  if (seconds < 60) return "Almost there. Thanks for your patience.";
  return "Taking longer than usual";
}

/**
 * The server goes to sleep when nobody has used the site for a while and needs up to a minute to start again. If it has
 * not answered after three seconds, this covers the page and says so; when it answers, the page loads again.
 */
export function WakeScreen() {
  const router = useRouter();
  const queries = useQueryClient();
  const [seconds, setSeconds] = useState<number | null>(null); // null: nothing to show

  useEffect(() => {
    let stopped = false;
    let checking = false;
    let lastAnswer = Date.now();
    let ticker: ReturnType<typeof setInterval> | undefined;

    async function answers(): Promise<boolean> {
      try {
        // The changing query string keeps the service worker and the browser from answering with a saved copy.
        const res = await fetch(`${API_ORIGIN}/healthz?t=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(ATTEMPT_LIMIT_MS) });
        return res.ok;
      } catch {
        return false;
      }
    }

    async function check(firstVisit: boolean) {
      if (checking) return;
      checking = true;
      const started = Date.now();
      let shown = false;
      const reveal = setTimeout(() => {
        if (!navigator.onLine) return; // no internet is a different problem; do not blame the server
        shown = true;
        const tick = () => setSeconds(Math.floor((Date.now() - started) / 1000));
        tick();
        ticker = setInterval(tick, 1000);
      }, SHOW_AFTER_MS);

      while (!stopped && !(await answers())) await new Promise((resolve) => setTimeout(resolve, RETRY_MS));

      clearTimeout(reveal);
      clearInterval(ticker);
      checking = false;
      if (stopped) return;
      lastAnswer = Date.now();
      if (shown && firstVisit) {
        // Pages that failed or came back empty while the server was asleep are loaded again from scratch.
        window.location.reload();
        return;
      }
      setSeconds(null);
      if (shown) {
        // Coming back to an open tab: fetch the data again without losing anything typed on the page.
        router.refresh();
        void queries.invalidateQueries();
      }
    }

    function onReturn() {
      if (document.visibilityState === "visible" && Date.now() - lastAnswer > SLEEPS_AFTER_MS) void check(false);
    }

    void check(true);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      stopped = true;
      clearInterval(ticker);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [router, queries]);

  if (seconds === null) return null;
  // Fills quickly at first and then slows down, so it never claims to be finished while people are still waiting.
  const progress = Math.round(95 * (1 - Math.exp(-seconds / 22)));

  return (
    <div role="dialog" aria-modal="true" aria-label="Kampus Trade is starting" className="fixed inset-0 z-[200] grid place-items-center bg-white p-6 text-center">
      <div className="flex w-full max-w-sm flex-col items-center gap-5">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small local icon that must not wait on the image optimiser */}
        <img src="/icons/icon-192.png" alt="Kampus Trade" width={80} height={80} className="rounded-2xl" />
        <Spinner className="size-8 text-forest" />
        <p role="status" className="min-h-14 text-lg font-bold">
          {message(seconds)}
        </p>
        <div role="progressbar" aria-label="Starting up" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="h-2 w-full overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-forest transition-[width] duration-1000 ease-linear" style={{ width: `${progress}%` }} />
        </div>
        {seconds >= 60 && (
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}

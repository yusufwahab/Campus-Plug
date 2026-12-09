"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";

type InstallEvent = Event & { prompt: () => Promise<void> };

const SNOOZED = "cp_install_later"; // when the person last pressed Later (or closed the browser's install box)
const INSTALLED = "cp_installed";
const SNOOZE_DAYS = 14;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // private mode or blocked storage: behave as if nothing was saved
  }
}
function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* nothing to do */
  }
}

/** True when the app is already installed and opened from the home screen. */
function runningInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Whether to leave the person alone: already installed, or they said Later recently. */
function shouldStayQuiet() {
  if (runningInstalled() || read(INSTALLED)) return true;
  const last = Number(read(SNOOZED));
  return Boolean(last) && Date.now() - last < SNOOZE_DAYS * 24 * 60 * 60 * 1000;
}

/**
 * Offers the PWA install prompt where the browser supports it (Android/desktop Chrome).
 * "Later" is remembered for two weeks on this device, so it does not come back on every page.
 */
export function InstallPrompt() {
  const [event, setEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep the browser's own banner away; we decide when to show ours
      if (!shouldStayQuiet()) setEvent(e as InstallEvent);
    };
    const onInstalled = () => {
      write(INSTALLED, "1");
      setEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  function later() {
    write(SNOOZED, String(Date.now()));
    setEvent(null);
  }

  if (!event) return null;
  return (
    <div className="fixed inset-x-4 bottom-20 z-40 flex items-center justify-between gap-3 rounded-card bg-ink p-4 text-white md:bottom-6 md:left-auto md:max-w-sm">
      <p className="text-sm font-semibold">Install Kampus Trade on your phone</p>
      <div className="flex gap-2">
        <Button variant="tertiary" className="border-white text-white hover:bg-white/10" onClick={later}>
          Later
        </Button>
        <Button
          onClick={async () => {
            await event.prompt();
            later(); // if they accepted, the app is installed and this never shows again; if they closed it, it waits two weeks
          }}
        >
          Install
        </Button>
      </div>
    </div>
  );
}

"use client";
import { useCallback, useMemo, useSyncExternalStore } from "react";

export type CartLine = {
  id: string; // listing public id, e.g. CP-P-123
  title: string;
  priceKobo: number;
  qty: number;
  max: number; // stock when it was added; the server checks again at checkout
  preorder: boolean;
  image: string | null;
  shopSlug: string;
  shopName: string;
  fulfilment: "pickup" | "delivery" | "both";
  deliveryFeeKobo: number;
};

const KEY = "cp_cart";
const EVENT = "cp-cart-change";

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
const snapshot = () => window.localStorage.getItem(KEY) ?? "[]";
const serverSnapshot = () => "[]";

function write(lines: CartLine[]) {
  window.localStorage.setItem(KEY, JSON.stringify(lines));
  window.dispatchEvent(new Event(EVENT));
}

function read(): CartLine[] {
  try {
    const parsed: unknown = JSON.parse(snapshot());
    return Array.isArray(parsed) ? (parsed as CartLine[]) : [];
  } catch {
    return [];
  }
}

/** The shopping cart, kept on this device. Prices are shown for convenience only: the server prices every order again. */
export function useCart() {
  const raw = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const lines = useMemo<CartLine[]>(() => {
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as CartLine[]) : [];
    } catch {
      return [];
    }
  }, [raw]);

  const add = useCallback((line: CartLine) => {
    const current = read();
    const found = current.find((l) => l.id === line.id);
    const next = found
      ? current.map((l) => (l.id === line.id ? { ...l, ...line, qty: Math.min(l.qty + line.qty, line.preorder ? 1000 : Math.max(line.max, 1)) } : l))
      : [...current, line];
    write(next);
  }, []);
  const setQty = useCallback((id: string, qty: number) => write(read().map((l) => (l.id === id ? { ...l, qty: Math.max(1, qty) } : l))), []);
  const remove = useCallback((id: string) => write(read().filter((l) => l.id !== id)), []);
  const removeMany = useCallback((ids: string[]) => write(read().filter((l) => !ids.includes(l.id))), []);

  const count = lines.reduce((n, l) => n + l.qty, 0);
  const subtotalKobo = lines.reduce((n, l) => n + l.qty * l.priceKobo, 0);
  return { lines, count, subtotalKobo, add, setQty, remove, removeMany };
}

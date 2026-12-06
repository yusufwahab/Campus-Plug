"use client";
import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormError } from "@/components/auth/AuthCard";
import { SignInPrompt } from "@/components/auth/SignInPrompt";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { ApiError, api, assetUrl } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import type { CartLine } from "@/lib/cart";
import { naira } from "@/lib/format";

const PAY_QUEUE_KEY = "cp_pay_queue";

type Choice = "pickup" | "delivery";

function bestChoice(line: CartLine, wanted: Choice): Choice {
  if (line.fulfilment === "both") return wanted;
  return line.fulfilment;
}

export default function CartPage() {
  const cart = useCart();
  const me = useMe();
  const router = useRouter();
  const [choice, setChoice] = useState<Record<string, Choice>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState(false);

  const groups = Object.values(
    cart.lines.reduce<Record<string, { slug: string; name: string; lines: CartLine[] }>>((acc, l) => {
      (acc[l.shopSlug] ??= { slug: l.shopSlug, name: l.shopName, lines: [] }).lines.push(l);
      return acc;
    }, {}),
  );

  const chosen = (slug: string) => choice[slug] ?? "pickup";
  const deliveryFor = (lines: CartLine[], slug: string) => {
    // One delivery fee per seller: the highest fee among their items that are being delivered.
    const fees = lines.filter((l) => bestChoice(l, chosen(slug)) === "delivery").map((l) => l.deliveryFeeKobo);
    return fees.length ? Math.max(...fees) : 0;
  };
  const total = groups.reduce((n, g) => n + g.lines.reduce((m, l) => m + l.qty * l.priceKobo, 0) + deliveryFor(g.lines, g.slug), 0);

  async function checkout(signedIn = false) {
    if (!me.data && !signedIn) return setPrompt(true);
    setBusy(true);
    setError(null);
    const created: string[] = [];
    const done: string[] = [];
    let failed: string | null = null;
    for (const g of groups) {
      for (const l of g.lines) {
        try {
          const order = await api<{ public_id: string }>("/orders", { method: "POST", body: { listing_id: l.id, quantity: l.qty, fulfilment: bestChoice(l, chosen(g.slug)) } });
          created.push(order.public_id);
          done.push(l.id);
        } catch (e) {
          failed = `${l.title}: ${e instanceof ApiError ? e.message : "could not be ordered."}`;
        }
      }
    }
    cart.removeMany(done);
    if (created.length) {
      window.sessionStorage.setItem(PAY_QUEUE_KEY, JSON.stringify(created));
      if (failed) window.sessionStorage.setItem("cp_pay_queue_note", failed);
      router.push("/checkout/queue");
      return;
    }
    setError(failed ?? "Could not place your orders.");
    setBusy(false);
  }

  if (cart.lines.length === 0) {
    return <EmptyState title="Your cart is empty" body="Add products from sellers you like, then pay for them together." action={{ label: "Browse listings", href: "/search" }} />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-24 md:pb-0">
      <h1 className="text-2xl font-extrabold md:text-3xl">Your cart</h1>
      {groups.map((g) => (
        <section key={g.slug} aria-label={`Items from ${g.name}`} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">
              From <Link href={`/shop/${g.slug}`} className="underline underline-offset-4">{g.name}</Link>
            </h2>
          </div>
          <Card className="divide-y divide-line p-0 md:p-0">
            {g.lines.map((l) => {
              const src = assetUrl(l.image);
              return (
                <div key={l.id} className="flex gap-3 p-4">
                  <div className="relative size-20 shrink-0 overflow-hidden rounded-input bg-ground">
                    {src && <Image src={src} alt="" fill unoptimized sizes="80px" className="object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link href={`/listing/${l.id}`} className="line-clamp-2 font-semibold hover:underline">{l.title}</Link>
                    <p className="mt-0.5 text-sm text-muted">{naira(l.priceKobo)} each</p>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <div className="inline-flex items-center rounded-full border border-line">
                        <button type="button" aria-label={`Fewer ${l.title}`} className="grid size-9 place-items-center disabled:opacity-40" disabled={l.qty <= 1} onClick={() => cart.setQty(l.id, l.qty - 1)}>
                          <Minus className="size-4" aria-hidden="true" />
                        </button>
                        <span className="min-w-8 text-center text-sm font-semibold" aria-live="polite">{l.qty}</span>
                        <button type="button" aria-label={`More ${l.title}`} className="grid size-9 place-items-center disabled:opacity-40" disabled={!l.preorder && l.qty >= l.max} onClick={() => cart.setQty(l.id, l.qty + 1)}>
                          <Plus className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="font-heading text-lg font-extrabold">{naira(l.qty * l.priceKobo)}</p>
                    </div>
                  </div>
                  <button type="button" aria-label={`Remove ${l.title}`} className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-ground hover:text-danger-fg" onClick={() => cart.remove(l.id)}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
            {g.lines.some((l) => l.fulfilment === "both") && (
              <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-2 p-4 text-sm">
                <legend className="sr-only">How you get items from {g.name}</legend>
                {(["pickup", "delivery"] as const).map((f) => (
                  <label key={f} className="flex min-h-11 items-center gap-2 font-semibold">
                    <input type="radio" name={`fulfilment-${g.slug}`} checked={chosen(g.slug) === f} onChange={() => setChoice({ ...choice, [g.slug]: f })} className="accent-forest" />
                    {f === "pickup" ? "Pick up" : `Delivered to my hall${deliveryFor(g.lines, g.slug) && f === "delivery" ? ` (${naira(deliveryFor(g.lines, g.slug))})` : ""}`}
                  </label>
                ))}
              </fieldset>
            )}
          </Card>
        </section>
      ))}

      <Card className="space-y-3">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-muted">{cart.count} item{cart.count === 1 ? "" : "s"} · {groups.length} seller{groups.length === 1 ? "" : "s"}</span>
          <span className="font-heading text-2xl font-extrabold">{naira(total)}</span>
        </div>
        <p className="text-xs text-muted">Each seller&apos;s items become their own protected order, so every seller is paid only after you confirm what you received. You pay for them one after another.</p>
        <FormError message={error} />
        <Button className="w-full" onClick={() => void checkout()} loading={busy}>
          <ShoppingCart className="size-4" aria-hidden="true" />
          Place orders and pay
        </Button>
      </Card>
      <SignInPrompt open={prompt} onClose={() => setPrompt(false)} reason="check out" onSignedIn={() => void checkout(true)} />
    </div>
  );
}

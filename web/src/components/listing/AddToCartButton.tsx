"use client";
import { Check, ShoppingCart } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useMe } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import type { CartLine } from "@/lib/cart";

/** Adds a product to the cart. Services are booked for a date and time, so they never go in the cart. */
export function AddToCartButton({ line, disabled, className }: { line: Omit<CartLine, "qty">; disabled?: boolean; className?: string }) {
  const cart = useCart();
  const me = useMe();
  const toast = useToast();
  const [added, setAdded] = useState(false);
  const inCart = cart.lines.find((l) => l.id === line.id)?.qty ?? 0;
  return (
    <Button
      variant="tertiary"
      className={className}
      disabled={disabled}
      onClick={() => {
        cart.add({ ...line, qty: 1 });
        setAdded(true);
        // Guests can fill a cart freely. The first time, say once that a quick account comes at checkout.
        const firstGuestAdd = !me.data && !window.localStorage.getItem("cp_cart_hint");
        if (firstGuestAdd) window.localStorage.setItem("cp_cart_hint", "1");
        toast(firstGuestAdd ? "Added to your cart. You will make a quick account when you check out." : "Added to your cart");
        setTimeout(() => setAdded(false), 1800);
      }}
    >
      {added ? <Check className="size-4" aria-hidden="true" /> : <ShoppingCart className="size-4" aria-hidden="true" />}
      {added ? "Added" : inCart > 0 ? `Add another (${inCart} in cart)` : "Add to cart"}
    </Button>
  );
}

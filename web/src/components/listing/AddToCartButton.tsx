"use client";
import { Check, ShoppingCart } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useCart } from "@/lib/cart";
import type { CartLine } from "@/lib/cart";

/** Adds a product to the cart. Services are booked for a date and time, so they never go in the cart. */
export function AddToCartButton({ line, disabled, className }: { line: Omit<CartLine, "qty">; disabled?: boolean; className?: string }) {
  const cart = useCart();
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
        toast("Added to your cart");
        setTimeout(() => setAdded(false), 1800);
      }}
    >
      {added ? <Check className="size-4" aria-hidden="true" /> : <ShoppingCart className="size-4" aria-hidden="true" />}
      {added ? "Added" : inCart > 0 ? `Add another (${inCart} in cart)` : "Add to cart"}
    </Button>
  );
}

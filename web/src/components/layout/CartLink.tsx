"use client";
import { ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useCart } from "@/lib/cart";

/** Header cart icon with the number of items waiting. */
export function CartLink() {
  const { count } = useCart();
  return (
    <Link href="/cart" aria-label={count ? `Cart, ${count} item${count === 1 ? "" : "s"}` : "Cart"} className="relative grid size-11 place-items-center rounded-full hover:bg-white">
      <ShoppingCart className="size-5" aria-hidden="true" />
      {count > 0 && <span className="absolute right-0.5 top-0.5 grid min-w-5 place-items-center rounded-full bg-lime px-1 text-[11px] font-extrabold leading-5 text-ink">{count}</span>}
    </Link>
  );
}

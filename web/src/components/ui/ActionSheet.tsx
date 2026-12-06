"use client";
import clsx from "clsx";
import { ChevronRight, SlidersHorizontal } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "./Button";
import { Modal } from "./Modal";

export type SheetAction = {
  label: string;
  /** One short line saying what will happen. */
  hint?: string;
  icon?: LucideIcon;
  tone?: "default" | "danger";
  /** Actions with the same group name sit together under a small heading. */
  group?: string;
  onSelect?: () => void;
  href?: string;
};

/**
 * One tidy "Manage" button in place of a row of buttons. It opens a sheet (a bottom sheet on phones, a card on larger
 * screens) listing what can be done, each with a one-line explanation, and risky actions set apart at the end.
 */
export function ManageButton({ title, subtitle, actions, label = "Manage", variant = "tertiary" }: { title: string; subtitle?: string; actions: SheetAction[]; label?: string; variant?: "tertiary" | "secondary" }) {
  const [open, setOpen] = useState(false);
  if (!actions.length) return null;

  const safe = actions.filter((a) => a.tone !== "danger");
  const risky = actions.filter((a) => a.tone === "danger");
  const groups = [...new Set(safe.map((a) => a.group ?? ""))].map((g) => ({ name: g, items: safe.filter((a) => (a.group ?? "") === g) }));

  function row(a: SheetAction) {
    const Icon = a.icon;
    const inner = (
      <>
        {Icon && (
          <span className={clsx("grid size-10 shrink-0 place-items-center rounded-full", a.tone === "danger" ? "bg-danger-bg text-danger-fg" : "bg-ground text-ink")}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
        )}
        <span className="min-w-0 flex-1 text-left">
          <span className={clsx("block text-sm font-bold", a.tone === "danger" && "text-danger-fg")}>{a.label}</span>
          {a.hint && <span className="block text-xs text-muted">{a.hint}</span>}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
      </>
    );
    const cls = "flex min-h-14 w-full items-center gap-3 rounded-input px-2 py-2 hover:bg-ground focus-visible:outline-offset-0";
    if (a.href) {
      return (
        <Link key={a.label} href={a.href} className={cls} onClick={() => setOpen(false)}>
          {inner}
        </Link>
      );
    }
    return (
      <button
        key={a.label}
        type="button"
        className={cls}
        onClick={() => {
          setOpen(false);
          // Let this sheet finish closing before whatever it opens next (a confirmation, say) takes over.
          setTimeout(() => a.onSelect?.(), 0);
        }}
      >
        {inner}
      </button>
    );
  }

  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        {label}
      </Button>
      <Modal open={open} title={title} onClose={() => setOpen(false)}>
        {subtitle && <p className="-mt-2 mb-3 text-sm text-muted">{subtitle}</p>}
        <div className="space-y-4">
          {groups.map((g) => (
            <section key={g.name || "main"} aria-label={g.name || "Actions"}>
              {g.name && <h3 className="mb-1 px-2 text-xs font-bold uppercase tracking-wider text-muted">{g.name}</h3>}
              <div className="space-y-0.5">{g.items.map(row)}</div>
            </section>
          ))}
          {risky.length > 0 && <div className="space-y-0.5 border-t border-line pt-3">{risky.map(row)}</div>}
        </div>
      </Modal>
    </>
  );
}

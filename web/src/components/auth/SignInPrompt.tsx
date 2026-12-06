"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { QuickAccount } from "@/components/auth/QuickAccount";
import { Modal } from "@/components/ui/Modal";
import type { User } from "@/lib/types";

const BUYING = /buy|check out|book/;

/** Why we ask, in one sentence, for the thing the guest just tried to do. */
function why(reason: string): string {
  if (BUYING.test(reason)) return "Your account tells the seller who the order is for, and your payment is held safely until you confirm you got it.";
  if (/message|reply/.test(reason)) return "So the seller can reply to you, and you can find the chat again later.";
  return "Your account keeps your orders, chats and saved items in one place.";
}

/**
 * Shown to guests who try to buy, chat, save or report. They can make a quick account right here
 * (name, email, code: no password) and carry on with what they were doing.
 */
export function SignInPrompt({ open, onClose, reason = "continue", onSignedIn }: { open: boolean; onClose: () => void; reason?: string; onSignedIn?: (user: User) => void }) {
  const next = encodeURIComponent(usePathname());
  return (
    <Modal open={open} title="Sign in to continue" onClose={onClose}>
      <p className="text-sm text-muted">
        Takes under a minute to {reason}. {why(reason)}
      </p>
      <div className="mt-4">
        {open && (
          <QuickAccount
            submitLabel="Continue with email"
            onDone={(user) => {
              onClose();
              onSignedIn?.(user);
            }}
          />
        )}
      </div>
      <p className="mt-4 border-t border-line pt-4 text-sm text-muted">
        Already have an account?{" "}
        <Link href={`/login?next=${next}`} className="font-semibold text-ink underline">
          Sign in
        </Link>
      </p>
    </Modal>
  );
}

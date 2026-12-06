"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, ChevronRight, Flag, Heart, Inbox, LayoutDashboard, MessageCircle, Package, ShieldCheck, ShoppingCart, Store } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { FormError } from "@/components/auth/AuthCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Input } from "@/components/ui/Field";
import { ConfirmModal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { ApiError, api, tokenStore } from "@/lib/api";
import { initials } from "@/components/layout/AccountChip";
import { RequireAuth, useMe, useSignOut } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { passwordSchema, profileSchema } from "@/lib/schemas";

type Profile = z.infer<typeof profileSchema>;
type Password = z.infer<typeof passwordSchema>;

type Row = { href: string; label: string; hint: string; icon: LucideIcon };

/** One list of the places that belong to this person, so they never have to hunt through the marketplace for them. */
function Places({ rows }: { rows: Row[] }) {
  return (
    <Card className="p-0 md:p-0">
      <ul className="divide-y divide-line">
        {rows.map(({ href, label, hint, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-ground">
              <Icon className="size-5 shrink-0 text-forest" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{label}</span>
                <span className="block text-xs text-muted">{hint}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Account() {
  const me = useMe();
  const client = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const signOut = useSignOut();
  const user = me.data;
  const cart = useCart();
  const [confirm, setConfirm] = useState<"signout" | "delete" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const profile = useForm<Profile>({ resolver: zodResolver(profileSchema), values: { full_name: user?.full_name ?? "" } });
  const password = useForm<Password>({ resolver: zodResolver(passwordSchema) });

  if (!user) return null;

  async function saveProfile(values: Profile) {
    try {
      await api("/me", { method: "PATCH", body: values });
      await client.invalidateQueries({ queryKey: ["me"] });
      toast("Profile saved");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not save", "error");
    }
  }

  async function savePassword(values: Password) {
    setPasswordError(null);
    try {
      await api("/me/password", { method: "POST", body: values });
      password.reset();
      await client.invalidateQueries({ queryKey: ["me"] });
      toast(user?.has_password ? "Password changed" : "Password set");
    } catch (e) {
      setPasswordError(e instanceof ApiError ? e.message : "Could not change your password.");
    }
  }

  async function toggleOptional(on: boolean) {
    await api("/me", { method: "PATCH", body: { notify_optional: on } });
    await client.invalidateQueries({ queryKey: ["me"] });
    toast(on ? "Optional notifications on" : "Optional notifications off", "info");
  }

  async function deleteAccount() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await api("/me", { method: "DELETE" });
      tokenStore.clear();
      client.clear();
      router.push("/");
    } catch (e) {
      setDeleteError(e instanceof ApiError ? e.message : "Could not delete your account.");
      setConfirm(null);
    } finally {
      setDeleting(false);
    }
  }

  const isAdmin = user.role === "admin" || user.role === "super_admin";
  const rows: Row[] = [
    { href: "/orders", label: "Orders", hint: "What you bought, its status and receipts", icon: Package },
    { href: "/messages", label: "Messages", hint: "Your chats with sellers", icon: MessageCircle },
    { href: "/saved", label: "Saved items", hint: "Things you saved for later", icon: Heart },
    { href: "/cart", label: "Cart", hint: cart.count ? `${cart.count} item${cart.count === 1 ? "" : "s"} waiting` : "Empty", icon: ShoppingCart },
    { href: "/requests?mine=1", label: "My requests", hint: "What you asked the campus for", icon: Inbox },
    { href: "/notifications", label: "Notifications", hint: "Updates about orders and chats", icon: Bell },
    { href: "/reports", label: "My reports", hint: "Reports you have made", icon: Flag },
  ];
  const selling: Row = isAdmin
    ? { href: "/admin", label: "Admin console", hint: "Users, sellers, listings, money and settings", icon: ShieldCheck }
    : user.role === "seller"
      ? { href: "/seller", label: "Seller dashboard", hint: "Your shop, listings, orders and earnings", icon: LayoutDashboard }
      : { href: "/seller/start", label: "Start selling", hint: "Open a shop with the same account", icon: Store };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-4">
        <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-forest font-heading text-lg font-extrabold text-lime">{initials(user.full_name)}</span>
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold">My account</h1>
          <p className="truncate text-sm text-muted">Signed in as {user.full_name}</p>
        </div>
      </div>
      <Places rows={[selling, ...rows]} />
      <h2 className="pt-4 text-xl font-extrabold">Settings</h2>
      <Card className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{user.email}</span>
        <Badge tone={user.email_verified ? "verified" : "pending"}>{user.email_verified ? "Email confirmed" : "Email not confirmed"}</Badge>
        {!user.email_verified && (
          <Button href="/verify-email" variant="tertiary">
            Confirm email
          </Button>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-bold">Profile</h2>
        <form onSubmit={profile.handleSubmit(saveProfile)} className="mt-3 space-y-3" noValidate>
          <Input label="Full name" error={profile.formState.errors.full_name?.message} {...profile.register("full_name")} />
          <Button type="submit" variant="secondary" loading={profile.formState.isSubmitting}>
            Save profile
          </Button>
        </form>
        <p className="mt-3 text-sm text-muted">
          Campus and hall are set in{" "}
          <Link className="font-semibold text-ink underline" href="/onboarding">
            onboarding
          </Link>
          .
        </p>
      </Card>

      <Card>
        <h2 className="text-lg font-bold">{user.has_password ? "Password" : "Set a password (optional)"}</h2>
        {!user.has_password && <p className="mt-1 text-sm text-muted">You sign in with a code from your email. Add a password if you would rather type one.</p>}
        <form onSubmit={password.handleSubmit(savePassword)} className="mt-3 space-y-3" noValidate>
          {user.has_password && <PasswordInput label="Current password" autoComplete="current-password" error={password.formState.errors.current_password?.message} {...password.register("current_password")} />}
          <PasswordInput label="New password" autoComplete="new-password" error={password.formState.errors.new_password?.message} {...password.register("new_password")} />
          <FormError message={passwordError} />
          <Button type="submit" variant="secondary" loading={password.formState.isSubmitting}>
            {user.has_password ? "Change password" : "Set password"}
          </Button>
        </form>
      </Card>


      <Card>
        <h2 className="text-lg font-bold">Notifications</h2>
        <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="size-5 accent-forest" checked={user.notify_optional} onChange={(e) => void toggleOptional(e.target.checked)} />
          <span>
            Optional updates (promotions, reminders, tips)
            <span className="block text-xs text-muted">Order and security messages always stay on.</span>
          </span>
        </label>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-bold">Sign out or delete</h2>
        <FormError message={deleteError} />
        <div className="flex flex-wrap gap-2">
          <Button variant="tertiary" onClick={() => setConfirm("signout")}>
            Sign out
          </Button>
          <Button variant="danger" onClick={() => setConfirm("delete")}>
            Delete account
          </Button>
        </div>
      </Card>

      <ConfirmModal open={confirm === "signout"} title="Sign out?" body="You will need to sign in again to chat, order or sell." confirmLabel="Sign out" onConfirm={signOut} onClose={() => setConfirm(null)} />
      <ConfirmModal
        open={confirm === "delete"}
        title="Delete your account?"
        body="Your profile is removed and you are signed out. Accounts with open orders or disputes cannot be deleted until those finish."
        confirmLabel="Delete account"
        destructive
        loading={deleting}
        onConfirm={deleteAccount}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}

export default function AccountPage() {
  return (
    <RequireAuth>
      <Account />
    </RequireAuth>
  );
}

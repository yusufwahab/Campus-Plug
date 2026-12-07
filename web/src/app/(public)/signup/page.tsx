"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ShoppingBag, Store } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { AuthCard, FormError } from "@/components/auth/AuthCard";
import { QuickAccount } from "@/components/auth/QuickAccount";
import { Button } from "@/components/ui/Button";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Input } from "@/components/ui/Field";
import { ApiError, api, tokenStore } from "@/lib/api";
import { safeNext } from "@/lib/safe-next";
import { signupSchema } from "@/lib/schemas";
import type { TokenOut } from "@/lib/types";

type Values = z.infer<typeof signupSchema>;

function SignInLink({ next }: { next: string }) {
  return (
    <p className="mt-4 text-sm text-muted">
      Already have an account?{" "}
      <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-ink underline">
        Sign in
      </Link>
    </p>
  );
}

/** Step one: say what a buyer account and a seller account are, and let them pick. One account can do both later. */
function Choose({ next }: { next: string }) {
  const q = (as: string) => `/signup?as=${as}${next !== "/" ? `&next=${encodeURIComponent(next)}` : ""}`;
  const options = [
    { as: "buyer", icon: ShoppingBag, title: "I want to buy", body: "Order food, items and services from students. Just your name and email: no password needed." },
    { as: "seller", icon: Store, title: "I want to sell", body: "Open a shop and list what you sell. You set a password, confirm your email and get verified." },
  ];
  return (
    <AuthCard title="Join Kampus Trade" subtitle="What would you like to do first? You can always do both with the same account.">
      <div className="space-y-3">
        {options.map(({ as, icon: Icon, title, body }) => (
          <Link key={as} href={q(as)} className="group flex items-center gap-4 rounded-card border-2 border-line p-4 transition-colors hover:border-ink">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-lime/40 text-forest">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{title}</span>
              <span className="block text-sm text-muted">{body}</span>
            </span>
            <ArrowRight className="size-5 shrink-0 text-muted group-hover:text-ink" aria-hidden="true" />
          </Link>
        ))}
      </div>
      <SignInLink next={next} />
    </AuthCard>
  );
}

function BuyerSignup({ next }: { next: string }) {
  const router = useRouter();
  return (
    <AuthCard title="Create your buyer account" subtitle="We email you a code to confirm it is you. No password to remember.">
      <QuickAccount submitLabel="Create account" onDone={() => router.push(next)} />
      <p className="mt-4 text-sm text-muted">
        Want to sell instead?{" "}
        <Link href="/signup?as=seller" className="font-semibold text-ink underline">
          Create a seller account
        </Link>
      </p>
      <SignInLink next={next} />
    </AuthCard>
  );
}

function SellerSignup({ next }: { next: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(signupSchema) });
  const errors = form.formState.errors;

  async function onSubmit(values: Values) {
    setError(null);
    try {
      const res = await api<TokenOut>("/auth/signup", { method: "POST", body: values, token: null });
      if (res.token) tokenStore.set(res.token);
      await client.invalidateQueries({ queryKey: ["me"] });
      router.push(`/verify-email?next=${encodeURIComponent(next)}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not create your account.");
    }
  }

  return (
    <AuthCard title="Create your seller account" subtitle="Step 1 of 3: your account. Next you confirm your email, then set up your shop.">
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Full name" autoComplete="name" error={errors.full_name?.message} {...form.register("full_name")} />
        <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
        <Input label="Phone number" type="tel" autoComplete="tel" hint="Your number stays hidden from other users until you both agree to share it." error={errors.phone?.message} {...form.register("phone")} />
        <PasswordInput label="Password" autoComplete="new-password" hint="At least 8 characters." error={errors.password?.message} {...form.register("password")} />
        <FormError message={error} />
        <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
          Create account
        </Button>
      </form>
      <SignInLink next={next} />
    </AuthCard>
  );
}

function Signup() {
  const params = useSearchParams();
  const as = params.get("as");
  const requested = params.get("next");
  if (as === "buyer") return <BuyerSignup next={safeNext(requested)} />;
  // Sellers land on shop setup after confirming their email, unless they were sent here from somewhere specific.
  if (as === "seller") return <SellerSignup next={requested ? safeNext(requested) : "/seller/start"} />;
  return <Choose next={safeNext(requested)} />;
}

export default function SignupPage() {
  return (
    <Suspense>
      <Signup />
    </Suspense>
  );
}

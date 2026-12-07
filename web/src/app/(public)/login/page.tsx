"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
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
import { codeSchema, loginSchema } from "@/lib/schemas";
import type { TokenOut, User } from "@/lib/types";
import { homeFor } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";

type Login = z.infer<typeof loginSchema>;
type Code = z.infer<typeof codeSchema>;

function LoginForm() {
  const router = useRouter();
  const client = useQueryClient();
  const requestedNext = useSearchParams().get("next");
  const next = safeNext(requestedNext);
  const [error, setError] = useState<string | null>(null);
  const [mfa, setMfa] = useState<{ token: string; enrolled: boolean; secret?: string } | null>(null);
  const [withCode, setWithCode] = useState(false);

  const creds = useForm<Login>({ resolver: zodResolver(loginSchema) });
  const code = useForm<Code>({ resolver: zodResolver(codeSchema) });

  async function finish(token: string) {
    tokenStore.set(token);
    await client.resetQueries({ queryKey: ["me"] }); // reset, not remove: the header keeps watching the same entry
    const user = await client.fetchQuery({ queryKey: ["me"], queryFn: () => api<User>("/me") });
    router.push(requestedNext ? next : homeFor(user));
  }

  async function onCreds(values: Login) {
    setError(null);
    try {
      const res = await api<TokenOut>("/auth/login", { method: "POST", body: values, token: null });
      if (res.mfa_required && res.mfa_token) {
        let secret: string | undefined;
        if (!res.mfa_enrolled) {
          secret = (await api<{ secret: string }>("/auth/mfa/enroll", { method: "POST", body: { mfa_token: res.mfa_token }, token: null })).secret;
        }
        setMfa({ token: res.mfa_token, enrolled: !!res.mfa_enrolled, secret });
      } else if (res.token) {
        await finish(res.token);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not sign in.");
    }
  }

  async function onCode(values: Code) {
    setError(null);
    try {
      const res = await api<TokenOut>("/auth/mfa/verify", { method: "POST", body: { mfa_token: mfa?.token, code: values.code }, token: null });
      if (res.token) await finish(res.token);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not verify the code.");
    }
  }

  if (mfa) {
    const emailForKey = creds.getValues("email");
    const otpauth = mfa.secret ? `otpauth://totp/Kampus%20Trade:${encodeURIComponent(emailForKey)}?secret=${mfa.secret}&issuer=Kampus%20Trade` : null;
    return (
      <AuthCard title="Two-step sign-in" subtitle={mfa.secret ? "Admin accounts are protected with a code from an authenticator app. This is a one-time setup." : "Open your authenticator app and type the 6-digit code for Kampus Trade."}>
        <form onSubmit={code.handleSubmit(onCode)} className="space-y-5" noValidate>
          {mfa.secret && (
            <ol className="space-y-4 text-sm">
              <li>
                <p className="font-semibold">1. Install an authenticator app</p>
                <p className="text-muted">Google Authenticator, Microsoft Authenticator or Authy all work.</p>
              </li>
              <li>
                <p className="font-semibold">2. Add Kampus Trade to it</p>
                <p className="text-muted">Choose &ldquo;Enter a setup key&rdquo; and paste this key.</p>
                <div className="mt-2 flex items-center gap-2 rounded-input border border-line bg-ground p-2">
                  <code className="min-w-0 flex-1 break-all px-1 font-mono text-sm" data-testid="mfa-secret">
                    {mfa.secret}
                  </code>
                  <Button variant="tertiary" className="shrink-0" onClick={() => void navigator.clipboard?.writeText(mfa.secret ?? "")}>
                    Copy
                  </Button>
                </div>
                {otpauth && (
                  <a href={otpauth} className="mt-2 inline-block font-semibold underline underline-offset-4">
                    On this phone? Open in your authenticator
                  </a>
                )}
              </li>
              <li>
                <p className="font-semibold">3. Type the 6-digit code it shows</p>
              </li>
            </ol>
          )}
          <Input label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} error={code.formState.errors.code?.message} {...code.register("code")} />
          <FormError message={error} />
          <Button type="submit" className="w-full" loading={code.formState.isSubmitting}>
            Verify and sign in
          </Button>
        </form>
      </AuthCard>
    );
  }

  if (withCode) {
    return (
      <AuthCard title="Sign in with a code" subtitle="We email you a 6-digit code. No password needed.">
        <QuickAccount mode="signin" submitLabel="Email me a code" onDone={(user) => router.push(requestedNext ? next : homeFor(user))} />
        <p className="mt-4 text-sm">
          <button type="button" className="min-h-11 font-semibold underline" onClick={() => setWithCode(false)}>
            Use my password instead
          </button>
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Welcome back" subtitle="Sign in to chat, order and sell.">
      <form onSubmit={creds.handleSubmit(onCreds)} className="space-y-4" noValidate>
        <Input label="Email" type="email" autoComplete="email" error={creds.formState.errors.email?.message} {...creds.register("email")} />
        <PasswordInput label="Password" autoComplete="current-password" error={creds.formState.errors.password?.message} {...creds.register("password")} />
        <FormError message={error} />
        <Button type="submit" className="w-full" loading={creds.formState.isSubmitting}>
          Sign in
        </Button>
      </form>
      <p className="mt-4 flex flex-wrap gap-x-5 text-sm">
        <button type="button" className="min-h-11 font-semibold underline" onClick={() => setWithCode(true)}>
          Email me a code instead
        </button>
        <Link href="/forgot-password" className="inline-flex min-h-11 items-center font-semibold underline">
          Forgot your password?
        </Link>
      </p>
      <p className="mt-2 text-sm text-muted">
        New here?{" "}
        <Link href={`/signup?next=${encodeURIComponent(next)}`} className="font-semibold text-ink underline">
          Create an account
        </Link>
      </p>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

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
  // Admins: after the password, a 6-digit code is emailed to them as the second step.
  const [mfa, setMfa] = useState<{ token: string; devCode: string | null } | null>(null);
  const [resent, setResent] = useState(false);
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
        setMfa({ token: res.mfa_token, devCode: res.dev_code ?? null });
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

  async function resend() {
    if (!mfa) return;
    setError(null);
    try {
      const res = await api<{ dev_code: string | null }>("/auth/mfa/resend", { method: "POST", body: { mfa_token: mfa.token }, token: null });
      setMfa({ ...mfa, devCode: res.dev_code ?? null });
      setResent(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not send a new code.");
    }
  }

  if (mfa) {
    return (
      <AuthCard title="Check your email" subtitle={`Admin sign-in has a second step. We sent a 6-digit code to ${creds.getValues("email")}. It works once and expires in 10 minutes.`}>
        <form onSubmit={code.handleSubmit(onCode)} className="space-y-4" noValidate>
          {mfa.devCode && (
            <p className="rounded-input bg-info-bg p-3 text-sm text-info-fg">
              Test mode (no email provider yet). Your code is <strong data-testid="dev-code">{mfa.devCode}</strong>
            </p>
          )}
          <Input label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus error={code.formState.errors.code?.message} {...code.register("code")} />
          <FormError message={error} />
          <Button type="submit" className="w-full" loading={code.formState.isSubmitting}>
            Verify and sign in
          </Button>
        </form>
        <p className="mt-4 flex flex-wrap items-center gap-x-5 text-sm">
          <button type="button" className="min-h-11 font-semibold underline" onClick={() => void resend()}>
            Send a new code
          </button>
          {resent && <span role="status" className="text-muted">New code sent. The old one no longer works.</span>}
          <button type="button" className="min-h-11 font-semibold underline" onClick={() => { setMfa(null); setResent(false); setError(null); code.reset(); }}>
            Start again
          </button>
        </p>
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

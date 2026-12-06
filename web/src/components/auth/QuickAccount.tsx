"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FormError } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { ApiError, api, tokenStore } from "@/lib/api";
import type { TokenOut, User } from "@/lib/types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^(\+234|234|0)\d{10}$/;

/**
 * Passwordless account for buyers: name, email and an optional phone, then a 6-digit code from their inbox.
 * The same form signs returning buyers in ("signin" mode only asks for the email).
 */
export function QuickAccount({ mode = "join", onDone, submitLabel }: { mode?: "join" | "signin"; onDone: (user: User) => void; submitLabel?: string }) {
  const client = useQueryClient();
  const [step, setStep] = useState<"details" | "code">("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    const found: Record<string, string> = {};
    if (mode === "join" && name.trim().length < 2) found.name = "Enter your name";
    if (!EMAIL.test(email.trim())) found.email = "Enter a valid email";
    const digits = phone.replace(/[\s-]/g, "");
    if (mode === "join" && digits && !PHONE.test(digits)) found.phone = "Enter a valid Nigerian phone number, like 0803 123 4567";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const body = mode === "join" ? { email: email.trim(), full_name: name.trim(), phone: digits || null } : { email: email.trim() };
      const res = await api<{ dev_code?: string | null }>("/auth/code/start", { method: "POST", body, token: null });
      setDevCode(res.dev_code ?? null);
      setStep("code");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send your code.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) return setErrors({ code: "Enter the 6-digit code" });
    setErrors({});
    setBusy(true);
    try {
      const res = await api<TokenOut>("/auth/code/verify", { method: "POST", body: { email: email.trim(), code: code.trim() }, token: null });
      if (!res.token) throw new Error("no token");
      tokenStore.set(res.token);
      await client.resetQueries({ queryKey: ["me"] }); // reset, not remove: the header keeps watching the same entry
      const user = await client.fetchQuery({ queryKey: ["me"], queryFn: () => api<User>("/me") });
      onDone(user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not check the code.");
      setBusy(false);
    }
  }

  if (step === "code") {
    return (
      <form onSubmit={verify} className="space-y-4" noValidate>
        <p className="text-sm">
          We emailed a 6-digit code to <strong className="break-all">{email.trim()}</strong>. It expires in 10 minutes.
        </p>
        {devCode && (
          <p className="rounded-input bg-info-bg p-3 text-sm text-info-fg">
            Test mode (no email provider yet). Your code is <strong data-testid="dev-code">{devCode}</strong>
          </p>
        )}
        <Input label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} error={errors.code} autoFocus />
        <FormError message={error} />
        <Button type="submit" className="w-full" loading={busy}>
          Continue
        </Button>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={() => { setStep("details"); setCode(""); setError(null); }}>
            Use a different email
          </button>
          <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={() => void send()}>
            Send a new code
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={send} className="space-y-4" noValidate>
      {mode === "join" && <Input label="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />}
      <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
      {mode === "join" && (
        <Input label="Phone number (optional)" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} hint="Helps the seller reach you about delivery. Hidden until you choose to share it." />
      )}
      <FormError message={error} />
      <Button type="submit" className="w-full" loading={busy}>
        {submitLabel ?? "Email me a code"}
      </Button>
      <p className="text-xs text-muted">No password needed. We send a code to your email each time you sign in this way.</p>
    </form>
  );
}

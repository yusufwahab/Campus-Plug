"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AuthCard, FormError } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/Button";
import { ApiError, api } from "@/lib/api";

function Unsubscribe() {
  const token = useSearchParams().get("token");
  const [email, setEmail] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "done" | "invalid">(token ? "loading" : "invalid");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    api<{ email: string }>("/unsubscribe", { query: { token }, token: null })
      .then((r) => {
        setEmail(r.email);
        setState("ready");
      })
      .catch(() => setState("invalid"));
  }, [token]);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await api("/unsubscribe", { method: "POST", body: { token }, token: null });
      setState("done");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not unsubscribe you. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (state === "invalid") {
    return (
      <AuthCard title="This link is not valid" subtitle="Open the Unsubscribe link in the email again, or write to us and we will remove you by hand.">
        <Button href="/contact">Contact us</Button>
      </AuthCard>
    );
  }
  if (state === "done") {
    return (
      <AuthCard title="You are unsubscribed" subtitle="You will not get these emails any more. We will still email you about your own orders and sign-in codes.">
        <Button href="/">Back to Kampus Trade</Button>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Unsubscribe" subtitle={email ? `Stop announcement emails to ${email}?` : "One moment…"}>
      <FormError message={error} />
      <Button className="w-full" onClick={() => void confirm()} loading={busy} disabled={state === "loading"}>
        Yes, unsubscribe me
      </Button>
    </AuthCard>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense>
      <Unsubscribe />
    </Suspense>
  );
}

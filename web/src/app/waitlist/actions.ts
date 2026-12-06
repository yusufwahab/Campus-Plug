"use server";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type WaitlistState = {
  status: "idle" | "done" | "error";
  message?: string;
  /** Sent back after an error so nobody has to type everything again. */
  values?: { name: string; email: string; phone: string };
};

const text = (form: FormData, key: string) => (typeof form.get(key) === "string" ? (form.get(key) as string).trim() : "");

/**
 * Runs on the server only. The browser never talks to the database: this validates, then hands the sign-up to the API,
 * which is the only thing that can write to it (nothing is given to the database's public roles, and no service key
 * ever reaches the web app).
 */
export async function joinWaitlist(_previous: WaitlistState, form: FormData): Promise<WaitlistState> {
  // Honeypot: a person never sees this field. A bot that filled it is told it worked, and nothing is saved.
  if (text(form, "company_url")) return { status: "done" };

  const name = text(form, "name");
  const email = text(form, "email").toLowerCase();
  const phone = text(form, "phone");
  const source = text(form, "src").replace(/[^\w.:\- ]/g, "").slice(0, 60);
  const values = { name, email, phone };

  if (!name) return { status: "error", message: "Tell us your name.", values };
  if (!EMAIL.test(email)) return { status: "error", message: "That email address does not look right.", values };

  try {
    const res = await fetch(`${API}/waitlist`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, phone: phone || null, source: source || null }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 422) {
      const data = (await res.json().catch(() => ({}))) as { detail?: { msg?: string }[] | string };
      const first = Array.isArray(data.detail) ? data.detail[0]?.msg : undefined;
      return { status: "error", message: first?.replace(/^Value error, /, "") ?? "Please check your details.", values };
    }
    if (!res.ok) throw new Error(`waitlist ${res.status}`);
    return { status: "done" };
  } catch (error) {
    console.error("Waitlist sign-up failed:", error instanceof Error ? error.message : "unknown error");
    return { status: "error", message: "Something went wrong on our side. Please try again.", values };
  }
}

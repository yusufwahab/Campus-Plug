import { z } from "zod";

export const PHONE_ERROR = "Enter a valid Nigerian phone number, like 0803 123 4567";

/** Accepts spaces, dashes and +234 forms, and returns the 0XXXXXXXXXX form; null when it is not a Nigerian number. */
export function cleanPhone(raw: string): string | null {
  const match = /^(?:\+?2340?|0)(\d{10})$/.exec(raw.replace(/[\s().-]/g, ""));
  return match ? `0${match[1]}` : null;
}

export const phoneSchema = z
  .string()
  .refine((v) => cleanPhone(v) !== null, PHONE_ERROR)
  .transform((v) => cleanPhone(v) ?? v);

export const loginSchema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });

export const signupSchema = z.object({
  full_name: z.string().min(2, "Enter your name"),
  email: z.string().email("Enter a valid email"),
  phone: phoneSchema,
  password: z.string().min(8, "Use at least 8 characters"),
});

export const forgotSchema = z.object({ email: z.string().email("Enter a valid email") });

export const resetSchema = z.object({ new_password: z.string().min(8, "Use at least 8 characters") });

export const codeSchema = z.object({ code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code") });

export const profileSchema = z.object({ full_name: z.string().min(2, "Enter your name") });

export const passwordSchema = z.object({
  current_password: z.string(), // empty for quick accounts; the API checks it when a password exists
  new_password: z.string().min(8, "Use at least 8 characters"),
});

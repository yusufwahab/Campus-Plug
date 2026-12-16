import type { BadgeTone } from "@/components/ui/Badge";

export const STATUS_TONE: Record<string, BadgeTone> = { sending: "pending", done: "verified", cancelled: "neutral" };
export const STATUS_LABEL: Record<string, string> = { sending: "Sending", done: "Sent", cancelled: "Stopped" };

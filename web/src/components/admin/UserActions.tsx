"use client";
import { Ban, BadgeCheck, Building2, PauseCircle, RotateCcw, TriangleAlert } from "lucide-react";
import { ManageButton } from "@/components/ui/ActionSheet";
import type { SheetAction } from "@/components/ui/ActionSheet";
import type { components } from "@/lib/api-schema";
import type { useAction } from "@/lib/hooks";

type User = components["schemas"]["UserOut"];

export type UserAction = { user: User; kind: "warn" | "suspended" | "banned" | "active" | "verifier" | "hall_rep" | "remove-verifier" | "remove-hall_rep" };

export function userActionCopy(a: UserAction) {
  const name = a.user.full_name;
  switch (a.kind) {
    case "warn": return { title: `Warn ${name}?`, description: "They are told why, in the app and by email, and the warning is kept on their record. Their account stays active.", confirm: "Send warning", destructive: false };
    case "suspended": return { title: `Suspend ${name}?`, description: "They are signed out and cannot sign in until you reactivate them.", confirm: "Suspend", destructive: true };
    case "banned": return { title: `Ban ${name}?`, description: "They are signed out and cannot sign in. Use this for serious or repeated violations.", confirm: "Ban", destructive: true };
    case "active": return { title: `Reactivate ${name}?`, description: "They can sign in again.", confirm: "Reactivate", destructive: false };
    case "verifier": return { title: `Make ${name} a Verifier?`, description: "They can review verification submissions assigned to them and nothing else in Admin.", confirm: "Grant permission", destructive: false };
    case "hall_rep": return { title: `Make ${name} a Hall Rep?`, description: "They can onboard and vouch for sellers and see their hall's requests. They cannot see student IDs or approve sellers.", confirm: "Grant permission", destructive: false };
    case "remove-verifier": return { title: `Remove ${name}'s Verifier permission?`, description: "They lose access to the verification queue.", confirm: "Remove permission", destructive: true };
    case "remove-hall_rep": return { title: `Remove ${name}'s Hall Rep permission?`, description: "They lose access to Hall Rep tools.", confirm: "Remove permission", destructive: true };
  }
}

export async function runUserAction(act: ReturnType<typeof useAction>, a: UserAction, reason: string) {
  const id = a.user.id;
  if (a.kind === "warn") {
    await act("POST", `/admin/users/${id}/warn`, { reason }, "Warning sent");
  } else if (a.kind === "suspended" || a.kind === "banned" || a.kind === "active") {
    await act("POST", `/admin/users/${id}/status`, { status: a.kind, reason }, "Account updated");
  } else {
    const permission = a.kind.replace("remove-", "") as "verifier" | "hall_rep";
    await act("POST", `/admin/users/${id}/permissions`, { permission, granted: !a.kind.startsWith("remove-"), reason }, "Permission updated");
  }
}

export function UserButtons({ user, onAction }: { user: User; onAction: (a: UserAction) => void }) {
  const isAdmin = user.role === "admin" || user.role === "super_admin";
  const actions: SheetAction[] = [];
  if (user.status === "active") {
    if (!isAdmin) actions.push({ label: "Warn", hint: "Send a warning that stays on their record", icon: TriangleAlert, group: "Account", onSelect: () => onAction({ user, kind: "warn" }) });
    actions.push({ label: "Suspend", hint: "Sign them out until you reactivate them", icon: PauseCircle, group: "Account", tone: "danger", onSelect: () => onAction({ user, kind: "suspended" }) });
    actions.push({ label: "Ban", hint: "For serious or repeated violations", icon: Ban, group: "Account", tone: "danger", onSelect: () => onAction({ user, kind: "banned" }) });
  } else {
    actions.push({ label: "Reactivate", hint: "Let them sign in again", icon: RotateCcw, group: "Account", onSelect: () => onAction({ user, kind: "active" }) });
  }
  if (!isAdmin) {
    const verifier = user.permissions.includes("verifier");
    const rep = user.permissions.includes("hall_rep");
    actions.push({ label: verifier ? "Remove Verifier" : "Make Verifier", hint: verifier ? "They lose the verification queue" : "Can review verification submissions", icon: BadgeCheck, group: "Permissions", onSelect: () => onAction({ user, kind: verifier ? "remove-verifier" : "verifier" }) });
    actions.push({ label: rep ? "Remove Hall Rep" : "Make Hall Rep", hint: rep ? "They lose the Hall Rep tools" : "Can onboard and vouch for sellers in their hall", icon: Building2, group: "Permissions", onSelect: () => onAction({ user, kind: rep ? "remove-hall_rep" : "hall_rep" }) });
  }
  return <ManageButton title={`Manage ${user.full_name}`} subtitle={user.email} actions={actions} />;
}

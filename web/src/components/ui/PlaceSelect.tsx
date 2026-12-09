"use client";
import { useState } from "react";
import clsx from "clsx";
import { Select } from "@/components/ui/Field";
import { PLACE_GROUPS, placesOfKind } from "@/components/ui/LocationOptions";
import type { PlaceOption } from "@/components/ui/LocationOptions";

const SHORT: Record<string, string> = { hall: "Hall", faculty: "Faculty", district: "Neighbourhood", area: "Other area" };

/**
 * Picks one place without one long mixed list: first the kind (Hall, Faculty, Neighbourhood, Other area),
 * then a dropdown holding only that kind. The value is still a single place id (a string; "" for none).
 */
export function PlaceSelect({
  label,
  hint,
  items,
  value,
  onChange,
  emptyLabel,
}: {
  label: string;
  hint?: string;
  items: PlaceOption[];
  value: string;
  onChange: (value: string) => void;
  emptyLabel: string;
}) {
  const kinds = PLACE_GROUPS.filter((g) => placesOfKind(items, g.kind).length > 0).map((g) => g.kind as string);
  const current = items.find((i) => String(i.id) === value);
  const [picked, setPicked] = useState<string | null>(null);
  const kind = picked ?? (current ? (current.kind ?? "hall") : (kinds[0] ?? "hall"));
  const list = placesOfKind(items, kind);

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">{label}</legend>
      <div role="radiogroup" aria-label={`${label}: kind of place`} className="flex flex-wrap gap-2">
        {kinds.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={k === kind}
            onClick={() => {
              setPicked(k);
              if (current && (current.kind ?? "hall") !== k) onChange("");
            }}
            className={clsx("min-h-11 rounded-full border-2 px-4 text-sm font-semibold", k === kind ? "border-ink bg-lime" : "border-line bg-white")}
          >
            {SHORT[k] ?? k}
          </button>
        ))}
      </div>
      <Select label={SHORT[kind] ?? "Place"} hint={hint} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{emptyLabel}</option>
        {list.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </Select>
    </fieldset>
  );
}

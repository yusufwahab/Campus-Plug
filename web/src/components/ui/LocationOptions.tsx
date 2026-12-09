/** A hall, faculty or general area on a campus, as the API returns it. */
export type PlaceOption = { id: number; name: string; kind?: string };

export const PLACE_GROUPS = [
  { kind: "hall", label: "Halls" },
  { kind: "faculty", label: "Faculties" },
  { kind: "district", label: "Neighbourhoods (off campus)" },
  { kind: "area", label: "Other areas" },
] as const;

/** The places of one kind, keeping the API's order. A place without a kind counts as a hall. */
export function placesOfKind(items: PlaceOption[], kind: string) {
  return items.filter((l) => (l.kind ?? "hall") === kind);
}

/** `<option>`s for a place `<Select>`, grouped under Halls, Faculties, Neighbourhoods and Other areas. Pass `kinds` to show only some groups. */
export function LocationOptions({ items, kinds }: { items: PlaceOption[]; kinds?: string[] }) {
  return (
    <>
      {PLACE_GROUPS.filter((g) => !kinds || kinds.includes(g.kind)).map((g) => {
        const list = placesOfKind(items, g.kind);
        return list.length ? (
          <optgroup key={g.kind} label={g.label}>
            {list.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </optgroup>
        ) : null;
      })}
    </>
  );
}

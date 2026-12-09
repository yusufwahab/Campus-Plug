"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthCard, FormError } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/States";
import { ApiError, api } from "@/lib/api";
import { RequireAuth } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";

type Campus = { id: number; name: string };
type Location = { id: number; name: string; campus_id: number; kind: string };
type Category = { id: number; slug: string; name: string; tint: string };

type Stay = "hostel" | "off_campus";
const OTHER = "other"; // the dropdown value for "my hall / neighbourhood is not listed"

const tintClass: Record<string, string> = { peach: "bg-peach", lilac: "bg-lilac", sky: "bg-sky", butter: "bg-butter", mint: "bg-mint" };

function Onboarding() {
  const router = useRouter();
  const client = useQueryClient();
  const next = safeNext(useSearchParams().get("next"));
  const campuses = useQuery({ queryKey: ["campuses"], queryFn: () => api<Campus[]>("/campuses") });
  const locations = useQuery({ queryKey: ["locations"], queryFn: () => api<Location[]>("/locations") });
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/categories") });
  const [campusId, setCampusId] = useState<number | null>(null);
  const [stay, setStay] = useState<Stay | null>(null);
  const [placeChoice, setPlaceChoice] = useState(""); // a place id, OTHER, or "" for nothing yet
  const [typed, setTyped] = useState("");
  const [facultyId, setFacultyId] = useState<number | null>(null);
  const [interests, setInterests] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const failed = campuses.isError || locations.isError || categories.isError;
  const loading = campuses.isPending || locations.isPending || categories.isPending;
  const campus = campusId ?? campuses.data?.[0]?.id ?? null;
  const places = locations.data?.filter((l) => l.campus_id === campus) ?? [];
  const faculties = places.filter((l) => l.kind === "faculty");
  const halls = places.filter((l) => l.kind === "hall");
  const districts = places.filter((l) => l.kind === "district");
  const options = stay === "hostel" ? halls : districts;
  const placeReady = stay !== null && (placeChoice === OTHER ? typed.trim().length >= 2 : placeChoice !== "");

  async function save() {
    if (!campus) return;
    if (!stay) return setError("Choose whether you stay in a hostel or not.");
    if (!placeReady) return setError(stay === "hostel" ? "Choose your hall, or type its name." : "Choose your neighbourhood, or type its name.");
    setSaving(true);
    setError(null);
    try {
      await api("/me/onboarding", {
        method: "POST",
        body: {
          campus_id: campus,
          stay_type: stay,
          location_id: placeChoice === OTHER ? null : Number(placeChoice),
          location_other: placeChoice === OTHER ? typed.trim() : "",
          faculty_id: facultyId,
          interests,
        },
      });
      await client.invalidateQueries({ queryKey: ["me"] });
      router.push(next);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save your choices.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthCard title="Set up your campus" subtitle="We use this to show sellers near you. You can change it any time.">
      {failed && <ErrorState message="Could not load campuses." onRetry={() => { void campuses.refetch(); void locations.refetch(); void categories.refetch(); }} />}
      {loading && !failed && (
        <div role="status" aria-label="Loading" className="space-y-3">
          <Skeleton className="h-11" />
          <Skeleton className="h-11" />
          <Skeleton className="h-24" />
        </div>
      )}
      {campuses.data && locations.data && categories.data && (
        <div className="space-y-5">
          <Select label="Campus" value={campus ?? ""} onChange={(e) => { setCampusId(Number(e.target.value)); setPlaceChoice(""); setTyped(""); setFacultyId(null); }}>
            {campuses.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <fieldset>
            <legend className="text-sm font-semibold">Where do you stay?</legend>
            <div role="radiogroup" aria-label="Where do you stay?" className="mt-2 grid grid-cols-2 gap-2">
              {([["hostel", "In a hostel"], ["off_campus", "Not in a hostel"]] as const).map(([value, text]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={stay === value}
                  onClick={() => { if (stay !== value) { setStay(value); setPlaceChoice(""); setTyped(""); } }}
                  className={clsx("min-h-11 rounded-input border-2 px-3 text-sm font-semibold", stay === value ? "border-ink bg-lime" : "border-line bg-white")}
                >
                  {text}
                </button>
              ))}
            </div>
          </fieldset>
          {stay && (
            <div className="space-y-3">
              <Select
                label={stay === "hostel" ? "Your hall" : "Your neighbourhood"}
                value={placeChoice}
                onChange={(e) => { setPlaceChoice(e.target.value); setTyped(""); }}
                hint="Never share your room number or house address."
              >
                <option value="">{stay === "hostel" ? "Choose your hall" : "Choose your neighbourhood"}</option>
                {options.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
                <option value={OTHER}>{stay === "hostel" ? "My hall is not listed" : "My neighbourhood is not listed"}</option>
              </Select>
              {placeChoice === OTHER && (
                <Input
                  label={stay === "hostel" ? "Type your hall" : "Type your neighbourhood"}
                  hint={stay === "hostel" ? "Just the hall's name." : "Just the area's name, for example Ojuelegba."}
                  value={typed}
                  maxLength={120}
                  autoFocus
                  onChange={(e) => setTyped(e.target.value)}
                />
              )}
            </div>
          )}
          {faculties.length > 0 && (
            <Select label="Your faculty (optional)" value={facultyId ?? ""} onChange={(e) => setFacultyId(e.target.value ? Number(e.target.value) : null)} hint="So you can find sellers where you spend your day.">
              <option value="">Choose your faculty</option>
              {faculties.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          )}
          <fieldset>
            <legend className="text-sm font-semibold">What are you into?</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {categories.data.map((c) => {
                const on = interests.includes(c.slug);
                return (
                  <button
                    key={c.slug}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setInterests(on ? interests.filter((s) => s !== c.slug) : [...interests, c.slug])}
                    className={clsx("min-h-11 rounded-full border-2 px-4 text-sm font-semibold", on ? "border-ink " + (tintClass[c.tint] ?? "bg-mint") : "border-line bg-white")}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <FormError message={error} />
          <Button className="w-full" onClick={save} loading={saving}>
            Finish
          </Button>
        </div>
      )}
    </AuthCard>
  );
}

export default function OnboardingPage() {
  return (
    <RequireAuth>
      <Suspense>
        <Onboarding />
      </Suspense>
    </RequireAuth>
  );
}

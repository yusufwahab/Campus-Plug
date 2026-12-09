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
type Department = { id: number; faculty_id: number; name: string };
type Category = { id: number; slug: string; name: string; tint: string };

const OTHER = "other"; // the dropdown value for "Others": the person types the name
const OFF = "off"; // the hall dropdown's "Staying off campus"

const tintClass: Record<string, string> = { peach: "bg-peach", lilac: "bg-lilac", sky: "bg-sky", butter: "bg-butter", mint: "bg-mint" };

function Onboarding() {
  const router = useRouter();
  const client = useQueryClient();
  const next = safeNext(useSearchParams().get("next"));
  const campuses = useQuery({ queryKey: ["campuses"], queryFn: () => api<Campus[]>("/campuses") });
  const locations = useQuery({ queryKey: ["locations"], queryFn: () => api<Location[]>("/locations") });
  const departments = useQuery({ queryKey: ["departments"], queryFn: () => api<Department[]>("/departments") });
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/categories") });
  const [campusId, setCampusId] = useState<number | null>(null);
  const [hall, setHall] = useState(""); // a hall id, OTHER, OFF, or "" for nothing yet
  const [hallTyped, setHallTyped] = useState("");
  const [district, setDistrict] = useState(""); // a neighbourhood id or OTHER (only when staying off campus)
  const [districtTyped, setDistrictTyped] = useState("");
  const [faculty, setFaculty] = useState(""); // a faculty id, OTHER, or "" for nothing yet
  const [facultyTyped, setFacultyTyped] = useState("");
  const [department, setDepartment] = useState(""); // a department id, OTHER, or "" (optional)
  const [departmentTyped, setDepartmentTyped] = useState("");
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
  const off = hall === OFF;
  // The faculty decides the departments on offer. Without a listed faculty, or when it has none, the person can type theirs.
  const facultyListed = faculty !== "" && faculty !== OTHER;
  const departmentOptions = facultyListed ? (departments.data ?? []).filter((d) => d.faculty_id === Number(faculty)) : [];
  const departmentTypedMode = faculty === OTHER || (facultyListed && !departments.isPending && departmentOptions.length === 0);
  const departmentText = departmentTypedMode || department === OTHER ? departmentTyped.trim() : "";

  async function save() {
    if (!campus) return;
    if (!hall) return setError("Choose your hall, or Staying off campus.");
    if (hall === OTHER && hallTyped.trim().length < 2) return setError("Type the name of your hall.");
    if (off && !district) return setError("Choose your neighbourhood.");
    if (off && district === OTHER && districtTyped.trim().length < 2) return setError("Type the name of your neighbourhood.");
    if (!faculty) return setError("Choose your faculty.");
    if (faculty === OTHER && facultyTyped.trim().length < 2) return setError("Type the name of your faculty.");
    if (departmentText.length === 1) return setError("Type the name of your department, or leave it empty.");
    const placeValue = off ? district : hall;
    const placeTyped = off ? districtTyped : hallTyped;
    setSaving(true);
    setError(null);
    try {
      await api("/me/onboarding", {
        method: "POST",
        body: {
          campus_id: campus,
          stay_type: off ? "off_campus" : "hostel",
          location_id: placeValue === OTHER ? null : Number(placeValue),
          location_other: placeValue === OTHER ? placeTyped.trim() : "",
          faculty_id: faculty && faculty !== OTHER ? Number(faculty) : null,
          faculty_other: faculty === OTHER ? facultyTyped.trim() : "",
          department_id: facultyListed && department && department !== OTHER ? Number(department) : null,
          department_other: departmentText,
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
          <Select label="Campus" value={campus ?? ""} onChange={(e) => { setCampusId(Number(e.target.value)); setHall(""); setHallTyped(""); setDistrict(""); setDistrictTyped(""); setFaculty(""); setFacultyTyped(""); setDepartment(""); setDepartmentTyped(""); }}>
            {campuses.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <div className="space-y-3">
            <Select label="Your hall" value={hall} onChange={(e) => { setHall(e.target.value); setHallTyped(""); setDistrict(""); setDistrictTyped(""); }} hint="Never share your room number or house address.">
              <option value="">Choose your hall</option>
              {halls.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
              <option value={OTHER}>Others</option>
              <option value={OFF}>Staying off campus</option>
            </Select>
            {hall === OTHER && <Input label="Type your hall" hint="Just the hall's name." value={hallTyped} maxLength={120} autoFocus onChange={(e) => setHallTyped(e.target.value)} />}
            {off && (
              <>
                <Select label="Your neighbourhood" value={district} onChange={(e) => { setDistrict(e.target.value); setDistrictTyped(""); }}>
                  <option value="">Choose your neighbourhood</option>
                  {districts.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                  <option value={OTHER}>Others</option>
                </Select>
                {district === OTHER && (
                  <Input label="Type your neighbourhood" hint="Just the area's name, for example Ojuelegba." value={districtTyped} maxLength={120} autoFocus onChange={(e) => setDistrictTyped(e.target.value)} />
                )}
              </>
            )}
          </div>
          {faculties.length > 0 && (
            <div className="space-y-3">
              <Select label="Your faculty" value={faculty} onChange={(e) => { setFaculty(e.target.value); setFacultyTyped(""); setDepartment(""); setDepartmentTyped(""); }} hint="So you can find sellers where you spend your day.">
                <option value="">Choose your faculty</option>
                {faculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
                <option value={OTHER}>Others</option>
              </Select>
              {faculty === OTHER && <Input label="Type your faculty" value={facultyTyped} maxLength={120} autoFocus onChange={(e) => setFacultyTyped(e.target.value)} />}
              {faculty !== "" && departmentTypedMode && (
                <Input label="Your department (optional)" value={departmentTyped} maxLength={120} onChange={(e) => setDepartmentTyped(e.target.value)} />
              )}
              {facultyListed && !departmentTypedMode && (
                <>
                  <Select label="Your department (optional)" value={department} onChange={(e) => { setDepartment(e.target.value); setDepartmentTyped(""); }} disabled={departments.isPending} hint="Only the departments in your faculty are listed.">
                    <option value="">Choose your department</option>
                    {departmentOptions.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                    <option value={OTHER}>Others</option>
                  </Select>
                  {department === OTHER && <Input label="Type your department" value={departmentTyped} maxLength={120} autoFocus onChange={(e) => setDepartmentTyped(e.target.value)} />}
                </>
              )}
            </div>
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

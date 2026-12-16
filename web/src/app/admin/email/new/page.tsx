"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { ReasonModal } from "@/components/admin/ReasonModal";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { ApiError, api } from "@/lib/api";
import type { components } from "@/lib/api-schema";
import { useApiQuery, useDebounced } from "@/lib/hooks";

type Info = components["schemas"]["MailingInfo"];
type Template = components["schemas"]["TemplateOut"];
type Audience = components["schemas"]["AudienceOut"];
type Rendered = components["schemas"]["RenderedOut"];
type Location = components["schemas"]["LocationAdmin"];

const EMPTY = { subject: "", heading: "", body: "", cta_label: "", cta_url: "" };

export default function NewEmail() {
  const router = useRouter();
  const toast = useToast();
  const info = useApiQuery<Info>(["admin-email-info"], "/admin/email/info");
  const places = useApiQuery<Location[]>(["admin-locations"], "/admin/locations");

  const [templateKey, setTemplateKey] = useState("");
  const [content, setContent] = useState(EMPTY);
  const [segment, setSegment] = useState("none");
  const [facultyId, setFacultyId] = useState("");
  const [hallId, setHallId] = useState("");
  const [addresses, setAddresses] = useState("");
  const [audience, setAudience] = useState<Audience | null>(null);
  const [audienceError, setAudienceError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Rendered | null>(null);
  const [testedFor, setTestedFor] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const contentKey = JSON.stringify(content);
  const ready = content.subject.trim().length >= 3 && content.body.trim().length >= 5;
  const tested = testedFor === contentKey;

  function pick(key: string) {
    setTemplateKey(key);
    const t = info.data?.templates.find((x: Template) => x.key === key);
    if (!t) return;
    setContent({ subject: t.subject, heading: t.heading, body: t.body, cta_label: t.cta_label, cta_url: t.cta_url });
    setSegment(t.audience);
  }

  // Who it goes to: recalculated a moment after any change, so the count on the button is always the real one.
  const audienceBody = useDebounced({ segment, faculty_id: facultyId ? Number(facultyId) : null, location_id: hallId ? Number(hallId) : null, addresses }, 500);
  useEffect(() => {
    let live = true;
    api<Audience>("/admin/email/audience", { method: "POST", body: audienceBody })
      .then((a) => {
        if (live) {
          setAudience(a);
          setAudienceError(null);
        }
      })
      .catch((e) => {
        if (live) {
          setAudience(null);
          setAudienceError(e instanceof ApiError ? e.message : "Could not work out who this goes to.");
        }
      });
    return () => {
      live = false;
    };
  }, [audienceBody]);

  // What it looks like: also recalculated a moment after any change.
  const debouncedContent = useDebounced(content, 600);
  useEffect(() => {
    if (debouncedContent.subject.trim().length < 3 || debouncedContent.body.trim().length < 5) return;
    let live = true;
    api<Rendered>("/admin/email/render", { method: "POST", body: debouncedContent })
      .then((r) => live && setPreview(r))
      .catch(() => live && setPreview(null));
    return () => {
      live = false;
    };
  }, [debouncedContent]);

  async function sendTest() {
    setTesting(true);
    try {
      await api("/admin/email/test", { method: "POST", body: content });
      setTestedFor(contentKey);
      toast("Test sent to your own email address. Check your inbox.");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not send the test.", "error");
    } finally {
      setTesting(false);
    }
  }

  function loadFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 400_000) {
      toast("That file is too big. Keep it under 400 KB, or split it.", "error");
      return;
    }
    void file.text().then((text) => setAddresses((prev) => (prev.trim() ? `${prev.trim()}\n${text}` : text)));
  }

  async function send(reason: string) {
    const created = await api<components["schemas"]["CampaignRow"]>("/admin/email/campaigns", {
      method: "POST",
      body: { ...content, template_key: templateKey, segment, faculty_id: facultyId ? Number(facultyId) : null, location_id: hallId ? Number(hallId) : null, addresses, confirm_count: audience?.total ?? 0, reason },
    });
    toast("Sending has started. Emails go out a few at a time.");
    router.push(`/admin/email/${created.id}`);
  }

  const categories = useMemo(() => [...new Set(info.data?.templates.map((t) => t.category) ?? [])], [info.data]);
  const faculties = places.data?.filter((l) => l.kind === "faculty" && l.enabled) ?? [];
  const halls = places.data?.filter((l) => l.kind === "hall" && l.enabled) ?? [];
  const usesPeople = segment !== "none" && segment !== "waitlist";
  const total = audience?.total ?? 0;
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setContent({ ...content, [k]: e.target.value });

  return (
    <>
      <PageHeader title="New email" />
      {info.data && !info.data.ready && (
        <p role="alert" className="mb-4 rounded-card border border-line bg-white p-4 text-sm">
          Bulk email is not switched on yet. Set <b>BULK_EMAIL_FROM</b> on the API (the address these emails are sent from). You can still write and preview, but sending is blocked until then.
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Card className="space-y-4 p-4 md:p-6">
            <h2 className="text-lg font-extrabold">1. The message</h2>
            <Select label="Start from a ready-made message" value={templateKey} onChange={(e) => pick(e.target.value)} hint="You can change every word afterwards.">
              <option value="">Choose one…</option>
              {categories.map((cat) => (
                <optgroup key={cat} label={cat}>
                  {info.data?.templates.filter((t) => t.category === cat).map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
            <Input label="Subject" value={content.subject} onChange={set("subject")} hint="Use {{first_name}} to greet each person by name." maxLength={200} />
            <Input label="Heading" value={content.heading} onChange={set("heading")} maxLength={200} />
            <Textarea label="Message" rows={8} value={content.body} onChange={set("body")} hint="Leave a blank line between paragraphs." maxLength={8000} />
            <div className="grid gap-4 md:grid-cols-2">
              <Input label="Button text (optional)" value={content.cta_label} onChange={set("cta_label")} maxLength={60} />
              <Input label="Button link" value={content.cta_url} onChange={set("cta_url")} hint="A page like /login, or a full https:// address." />
            </div>
          </Card>

          <Card className="space-y-4 p-4 md:p-6">
            <h2 className="text-lg font-extrabold">2. Who gets it</h2>
            <Select label="People on the platform" value={segment} onChange={(e) => setSegment(e.target.value)} hint={info.data?.segments.find((s) => s.key === segment)?.hint}>
              {info.data?.segments.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </Select>
            {usesPeople && (
              <div className="grid gap-4 md:grid-cols-2">
                <Select label="Only this faculty (optional)" value={facultyId} onChange={(e) => setFacultyId(e.target.value)}>
                  <option value="">Any faculty</option>
                  {faculties.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </Select>
                <Select label="Only this hall (optional)" value={hallId} onChange={(e) => setHallId(e.target.value)}>
                  <option value="">Any hall</option>
                  {halls.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <Textarea
              label="Other people (not on the platform yet)"
              rows={5}
              value={addresses}
              onChange={(e) => setAddresses(e.target.value)}
              hint="Type or paste email addresses: one per line, or separated by commas. “Ada, ada@email.com” also works."
              placeholder={"ada@example.com\nbola@example.com"}
            />
            <div>
              <label className="text-sm font-semibold" htmlFor="email-file">
                Or load a file
              </label>
              <input id="email-file" type="file" accept=".csv,.txt,text/csv,text/plain" className="mt-1.5 block w-full text-sm" onChange={(e) => { loadFile(e.target.files?.[0]); e.target.value = ""; }} />
              <p className="mt-1 text-xs text-muted">A .csv or .txt with emails (and optionally names). It is added to the box above, so you can check it.</p>
            </div>
            {audienceError && <p role="alert" className="text-sm text-danger-fg">{audienceError}</p>}
            {audience && (
              <div className="rounded-card bg-ground p-4 text-sm" aria-live="polite">
                <p className="text-base font-extrabold">{audience.total} {audience.total === 1 ? "person" : "people"} will get this</p>
                <ul className="mt-2 space-y-1 text-muted">
                  {audience.from_segment > 0 && <li>{audience.from_segment} from the platform group</li>}
                  {audience.from_list > 0 && <li>{audience.from_list} from your typed or loaded list{audience.typed_already_users > 0 ? ` (${audience.typed_already_users} already have accounts)` : ""}</li>}
                  {audience.duplicates > 0 && <li>{audience.duplicates} repeats removed</li>}
                  {audience.skipped_suppressed > 0 && <li>{audience.skipped_suppressed} left out: they unsubscribed</li>}
                  {audience.skipped_opted_out > 0 && <li>{audience.skipped_opted_out} left out: they turned off optional emails</li>}
                  {audience.invalid_total > 0 && <li className="text-danger-fg">{audience.invalid_total} were not email addresses and were ignored: {audience.invalid.join(", ")}{audience.invalid_total > audience.invalid.length ? "…" : ""}</li>}
                </ul>
                {audience.sample.length > 0 && <p className="mt-2 text-xs text-muted">For example: {audience.sample.map((p) => p.email).join(", ")}</p>}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="space-y-3 p-4 md:p-6 lg:sticky lg:top-4">
            <h2 className="text-lg font-extrabold">3. Check and send</h2>
            {preview ? (
              <iframe title="How the email will look" sandbox="" srcDoc={preview.html} className="h-[28rem] w-full rounded-card border border-line bg-ground" />
            ) : (
              <p className="rounded-card bg-ground p-6 text-sm text-muted">Fill in the subject and message to see how the email will look.</p>
            )}
            <p className="text-xs text-muted">
              {info.data ? `${info.data.sent_today} of ${info.data.daily_limit} emails used in the last 24 hours. ` : ""}
              {total > 0 && info.data && total > Math.max(info.data.daily_limit - info.data.sent_today, 0) ? "This is more than today’s limit, so it will finish over more than one day. " : ""}
              You can raise the limit in Settings once your email plan allows it.
            </p>
            <div className="flex flex-col gap-2 md:flex-row">
              <Button variant="tertiary" onClick={() => void sendTest()} loading={testing} disabled={!ready || !info.data?.ready}>
                Send me a test
              </Button>
              <Button onClick={() => setConfirming(true)} disabled={!ready || !tested || total < 1 || !info.data?.ready}>
                Send to {total} {total === 1 ? "person" : "people"}
              </Button>
            </div>
            {ready && !tested && <p className="text-xs text-muted">Send yourself a test first. It unlocks the Send button, and you must send a new test after changing the message.</p>}
          </Card>
        </div>
      </div>
      <ReasonModal
        open={confirming}
        title={`Send to ${total} ${total === 1 ? "person" : "people"}?`}
        description="This cannot be undone once the emails are sent, though you can stop the ones still waiting. Say why you are sending it."
        confirmLabel={`Send to ${total}`}
        onConfirm={send}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}

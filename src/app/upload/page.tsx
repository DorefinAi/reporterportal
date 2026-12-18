"use client";

import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { type Attachment, VisualPicker, toAttachment } from "@/components/send/MediaPicker";
import { type UploadJob, UploadList, jobActive } from "@/components/send/UploadList";
import { supabase } from "@/lib/supabase";
import { UploadError, fileProblem, uploadFile } from "@/lib/uploads";
import { useApp } from "@/components/AppShell";
import {
  type Draft,
  LIMITS,
  STORY_TYPES,
  STORY_TYPE_HINTS,
  emptyDraft,
  loadDraft,
  normaliseReporterCode,
  placeLabel,
  sameDraft,
  saveDraft,
  slugPreview,
  slugReady,
  splitStory,
  todaySlugDate,
} from "@/lib/portal";

type Feedback =
  | { kind: "sent"; headline: string; slug: string | null; note: string | null; files: number; noFiles: boolean }
  | { kind: "error"; message: string }
  | null;

const field =
  "w-full rounded-xl border border-border bg-card px-3 py-3 text-[16px] outline-none transition-colors focus:border-brand placeholder:text-muted";
const help = "mt-1.5 text-xs text-muted";

function Section({ title, hint, htmlFor, required, children }: { title: string; hint?: string; htmlFor?: string; required?: boolean; children: React.ReactNode }) {
  const Title = htmlFor ? "label" : "h2";
  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-xs">
      <Title {...(htmlFor ? { htmlFor } : {})} className="mb-3 block text-[15px] font-black text-brand">
        {title}
        {required && <span aria-hidden="true" className="ml-0.5 text-signal">*</span>}
        {hint && <span className="ml-1.5 text-xs font-semibold text-muted">{hint}</span>}
      </Title>
      {children}
    </section>
  );
}

function Counter({ value, max, id }: { value: string; max: number; id: string }) {
  const near = value.length > max * 0.9;
  return <p id={id} className={`mt-1 text-right text-xs ${near ? "font-semibold text-signal" : "text-muted"}`}>{value.length}/{max}</p>;
}

export default function SendStoryPage() {
  const { userId, sendStory, live, districts, districtsState, reloadDistricts } = useApp();
  // AppShell only renders pages in the browser after login, so reading storage here is safe.
  const [draft, setDraft] = useState<Draft>(() => loadDraft(userId));
  const [files, setFiles] = useState<Attachment[]>([]);
  const filesRef = useRef(files);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  /** Files on their way to the office, oldest first. One is sent at a time. */
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const jobsRef = useRef<UploadJob[]>([]);
  const uploading = useRef(false);
  /** Files the picker refused (wrong type or too large), named for the reporter. */
  const [refused, setRefused] = useState<string | null>(null);
  useEffect(
    () => () => {
      filesRef.current.forEach((a) => URL.revokeObjectURL(a.url));
      jobsRef.current.forEach((j) => URL.revokeObjectURL(j.att.url));
    },
    []
  );
  const addFiles = (list: File[]) => {
    const ok = list.filter((x) => fileProblem(x) === null);
    const bad = list.filter((x) => fileProblem(x) !== null);
    setRefused(bad.length ? bad.map((x) => `${x.name}: ${fileProblem(x)}`).join(" ") : null);
    setFiles((f) => [...f, ...ok.map((x) => toAttachment(x))]);
  };

  const changeJobs = (f: (js: UploadJob[]) => UploadJob[]) => {
    jobsRef.current = f(jobsRef.current);
    setJobs(jobsRef.current);
  };
  const patchJob = (key: string, p: Partial<UploadJob>) => changeJobs((js) => js.map((j) => (j.key === key ? { ...j, ...p } : j)));

  /** Sends the next waiting file, then the one after, until none is waiting. */
  const pump = () => {
    if (uploading.current) return;
    const next = jobsRef.current.find((j) => j.state === "waiting");
    if (!next) return;
    uploading.current = true;
    patchJob(next.key, { state: "sending", error: null });
    let shown = 0;
    void (async () => {
      try {
        await uploadFile({
          submissionId: next.submissionId,
          file: next.att.file,
          uploadId: next.uploadId,
          token: async () => (await supabase().auth.getSession()).data.session?.access_token ?? null,
          onUploadId: (id) => patchJob(next.key, { uploadId: id }),
          onProgress: (n) => {
            // At most four screen updates a second.
            const t = Date.now();
            if (t - shown < 250) return;
            shown = t;
            patchJob(next.key, { sent: n });
          },
        });
        patchJob(next.key, { state: "sent", sent: next.att.file.size });
      } catch (err) {
        const e = err instanceof UploadError ? err : new UploadError("Not sent. Tap Retry.", true);
        patchJob(next.key, { state: "failed", error: e.message, canRetry: e.retry });
      } finally {
        uploading.current = false;
        pump();
      }
    })();
  };
  const retryJob = (key: string) => {
    patchJob(key, { state: "waiting", error: null });
    pump();
  };
  const dropJobs = (keep: (j: UploadJob) => boolean) =>
    changeJobs((js) => js.filter((j) => (keep(j) ? true : (URL.revokeObjectURL(j.att.url), false))));
  const busyUploading = jobs.some(jobActive);

  // Closing or reloading the page stops an upload: ask first.
  useEffect(() => {
    if (!busyUploading) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busyUploading]);
  const removeFile = (id: string) => setFiles((f) => f.filter((a) => (a.id === id ? (URL.revokeObjectURL(a.url), false) : true)));
  /** The latest draft, for comparing after an await */
  const draftRef = useRef(draft);
  const [sending, setSending] = useState(false);
  const [slow, setSlow] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  /** What the reporter sees in the code box: the raw typing, tidied on blur and before sending. */
  const [codeText, setCodeText] = useState(draft.reporter_code);
  /** "Now" for the date and the preview; refreshed so a page left open past midnight (Indian time) shows the new day. */
  const [now, setNow] = useState(() => new Date());
  const [kept, setKept] = useState(true);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const inFlight = useRef(false);
  const feedbackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sending) return;
    const t = window.setTimeout(() => setSlow(true), 6000);
    return () => {
      window.clearTimeout(t);
      setSlow(false);
    };
  }, [sending]);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    const t = window.setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (feedback) feedbackRef.current?.focus();
  }, [feedback]);

  // Every change is kept on this phone at once (with its client_id), so a reload or a dropped network loses nothing.
  const replaceDraft = (next: Draft) => {
    draftRef.current = next;
    setDraft(next);
    return saveDraft(userId, next);
  };

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setCopyState("idle");
    setKept(replaceDraft({ ...draftRef.current, [key]: value }));
    setFeedback((f) => (f?.kind === "error" ? null : f));
  };

  const parts = splitStory(draft.body);
  const headlineTooLong = parts.headline.length > LIMITS.headline;
  const district = districts.find((d) => d.code === draft.location_code);
  // A saved district that is not in the loaded list counts as not picked (the list may have changed since).
  const districtOk = !districtsState.loading && district !== undefined;
  const checked: Draft = districtOk ? draft : { ...draft, location_code: "" };
  const preview = slugPreview(checked, now);
  const placeText = placeLabel(district, draft.location_place);

  const missing: string[] = [];
  if (!parts.headline) missing.push("the story (heading on the first line)");
  if (!draft.reporter_code) missing.push("your reporter code");
  if (!districtOk) missing.push("the district");
  if (!draft.slug_subject.trim()) missing.push("the slug subject");
  if (!draft.story_type) missing.push("the story type");
  const bodyEmpty = parts.headline !== "" && parts.body === "";
  const bodyTooLong = parts.body.length > LIMITS.body;
  const slugOk = slugReady(checked, now);
  const ready = missing.length === 0 && !headlineTooLong && !bodyEmpty && !bodyTooLong && slugOk;

  const copySlug = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(slug);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setFeedback(null);
    // Tidy the code box before sending; the draft already holds the tidy value.
    setCodeText(draftRef.current.reporter_code);
    const sent = draftRef.current;
    const sentPreview = slugPreview(sent);
    try {
      const { slug, id } = await sendStory(sent);
      // Stored. Start a new draft with a new client_id. The reporter and district stay for the next story.
      const fresh: Draft = { ...emptyDraft(), reporter_code: sent.reporter_code, location_code: sent.location_code };
      if (sameDraft(draftRef.current, sent)) {
        draftRef.current = fresh;
        setDraft(fresh);
        setKept(saveDraft(userId, fresh));
      } else {
        // Changed while sending (the form is locked, so only in theory): keep the text under a new client_id.
        setKept(replaceDraft({ ...draftRef.current, client_id: fresh.client_id }));
      }
      const headline = splitStory(sent.body).headline;
      const picked = filesRef.current;
      const attach = live && id !== null && picked.length > 0;
      setFeedback({
        kind: "sent", headline, slug, note: slug ? null : (sentPreview.note ?? "The office will make the slug."),
        files: attach ? picked.length : 0, noFiles: live && id === null && picked.length > 0,
      });
      if (attach) {
        changeJobs((js) => [
          ...js,
          ...picked.map((att) => ({
            key: `${id}:${att.id}`, submissionId: id, headline, att, state: "waiting" as const, sent: 0, error: null, canRetry: true, uploadId: null,
          })),
        ]);
        pump();
      } else {
        picked.forEach((a) => URL.revokeObjectURL(a.url));
      }
      setFiles([]);
      setRefused(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setFeedback({ kind: "error", message: err instanceof Error ? err.message : "Not sent — try again. Your story is kept on this phone." });
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const sendHelp = sending
    ? "Keep this page open. Tapping again will not send it twice."
    : districtsState.loading
      ? "Loading the districts…"
      : headlineTooLong
      ? "The first line (heading) is too long."
      : missing.length > 0
        ? `Still needed: ${missing.join(", ")}.`
        : bodyEmpty
          ? "Write the story below the heading (leave one empty line after the heading)."
          : bodyTooLong
            ? "The story is too long."
            : !slugOk
              ? (preview.note ?? "Check the slug.")
              : kept
                ? "Your story is kept on this phone until it is sent."
                : "This browser is not keeping a copy. Don't close the page before it is sent.";

  return (
    <div className="pb-8">
      <header className="sticky top-0 z-40 border-b border-border bg-background px-4 py-5 md:px-12">
        <h1 className="text-[24px] font-black leading-tight tracking-[-0.03em] text-brand">Send a story</h1>
        <p className="mt-0.5 text-sm text-muted">Story text, photos and videos for the office.</p>
      </header>

      <div className="mx-auto max-w-2xl space-y-6 px-4 pb-12 pt-6 md:max-w-3xl md:px-12">
        {feedback?.kind === "sent" && (
          <div ref={feedbackRef} tabIndex={-1} role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 outline-none">
            <p className="text-lg font-black text-emerald-900">Sent</p>
            <p className="mt-1 text-sm text-emerald-900">“{feedback.headline}”</p>
            {feedback.slug ? (
              <p className="mt-2 break-all rounded-lg bg-card px-3 py-2 font-mono text-sm font-semibold text-foreground">{feedback.slug}</p>
            ) : (
              <p className="mt-2 text-sm text-emerald-900">{feedback.note}</p>
            )}
            {live ? (
              <p className="mt-2 text-sm text-emerald-900">
                {feedback.files > 0
                  ? `Your ${feedback.files === 1 ? "file is" : `${feedback.files} files are`} uploading below. Keep this page open until each says Sent.`
                  : feedback.noFiles
                    ? "The files could not be attached. Send them by FTP with this slug."
                    : "No files attached. You can also send photos and videos by FTP with this slug."}
              </p>
            ) : (
              <p className="mt-2 text-sm text-emerald-900">Demo mode: nothing reached the office.</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => setFeedback(null)} className="min-h-11 rounded-xl border border-border bg-card px-4 text-sm font-bold text-brand press-effect">Write another</button>
            </div>
          </div>
        )}

        <UploadList jobs={jobs} onRetry={retryJob} onRemove={(key) => dropJobs((j) => j.key !== key)} onClear={() => dropJobs(jobActive)} />

        {!live && (
          <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-bold text-amber-900">
            Demo mode — nothing reaches the office
          </p>
        )}

        <form onSubmit={send} className="space-y-6" noValidate aria-busy={sending}>
          <p className="text-xs text-muted"><span aria-hidden="true" className="font-bold text-signal">*</span> Required</p>

          {/* Locked while sending, so what is stored is exactly what was on screen */}
          <fieldset disabled={sending} className="min-w-0 space-y-6 border-0 p-0">
          <div className="grid gap-6 md:grid-cols-2">
            <Section title="Date" hint="(automatic)">
              <p className="font-mono text-[18px] font-bold tracking-wide text-foreground">{todaySlugDate(now)}</p>
              <p className={help}>Today, in Indian time. It cannot be changed.</p>
            </Section>

            <Section title="Reporter code" htmlFor="reporter-code" required>
              <input id="reporter-code" type="text" value={codeText} maxLength={LIMITS.reporterCode * 2} required
                autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} lang="en"
                onChange={(e) => {
                  setCodeText(e.target.value);
                  update("reporter_code", normaliseReporterCode(e.target.value));
                }}
                onBlur={() => setCodeText(normaliseReporterCode(codeText))}
                placeholder="e.g. KAMALKANT" aria-describedby="reporter-help" className={`${field} font-semibold uppercase`} />
              <p id="reporter-help" className={help}>Your own code, as in the slug</p>
            </Section>

            <Section title="District" htmlFor="district" required>
              <select id="district" required value={draft.location_code} onChange={(e) => update("location_code", e.target.value)}
                disabled={districtsState.loading} aria-describedby={districtsState.error ? "district-error" : undefined}
                className={`${field} min-h-12 appearance-auto`}>
                <option value="">Choose a district</option>
                {districts.map((d) => <option key={d.code} value={d.code}>{d.name} ({d.code})</option>)}
              </select>
              {districtsState.loading && <p role="status" className={help}>Loading districts…</p>}
              {districtsState.error && (
                <div id="district-error" role="alert" className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5">
                  <p className="min-w-0 flex-1 text-sm text-red-900">{districtsState.error}</p>
                  <button type="button" onClick={() => void reloadDistricts()}
                    className="min-h-11 rounded-xl border border-border bg-card px-4 text-sm font-bold text-brand press-effect">Try again</button>
                </div>
              )}
              {!districtsState.loading && !districtsState.error && districts.length === 0 && (
                <p className={help}>No districts are set up yet.</p>
              )}
            </Section>

            <Section title="Rural place" htmlFor="location-place" hint="(optional)">
              <input id="location-place" type="text" value={draft.location_place} maxLength={LIMITS.locationPlace}
                onChange={(e) => update("location_place", e.target.value)} placeholder="e.g. Chomu"
                aria-describedby={placeText ? "place-label" : undefined} className={field} />
              {placeText && <p id="place-label" className={help}>Shown as: {placeText}</p>}
            </Section>

            <Section title="Slug subject" htmlFor="slug-subject" required>
              <input id="slug-subject" type="text" value={draft.slug_subject} maxLength={LIMITS.slugSubject} required
                autoCapitalize="characters" autoCorrect="off" spellCheck={false}
                onChange={(e) => update("slug_subject", e.target.value)} placeholder="e.g. TANKER OVERTURN"
                aria-describedby="slug-help slug-count" className={`${field} font-semibold uppercase`} />
              <p id="slug-help" className={help}>English words for the slug, e.g. TANKER OVERTURN</p>
              <Counter value={draft.slug_subject} max={LIMITS.slugSubject} id="slug-count" />
            </Section>

            <Section title="Story type" htmlFor="story-type" required>
              <select id="story-type" required value={draft.story_type} onChange={(e) => update("story_type", e.target.value)}
                className={`${field} min-h-12 appearance-auto`}>
                <option value="">Choose a type</option>
                {STORY_TYPES.map((t) => <option key={t} value={t}>{STORY_TYPE_HINTS[t] ? `${t} (${STORY_TYPE_HINTS[t]})` : t}</option>)}
              </select>
            </Section>
          </div>

          <Section title="Story" htmlFor="body" required>
            <p id="body-help" className="-mt-1 mb-2 text-xs text-muted">Write the heading on the first line, leave one empty line, then the story.</p>
            <textarea id="body" required value={draft.body} maxLength={LIMITS.body} rows={12} aria-describedby="body-help body-count"
              onChange={(e) => update("body", e.target.value)} placeholder={"ट्रक पलटा, हाईवे पर लंबा जाम\n\nसुबह 8 बजे इंदौर रोड पर एक तेल टैंकर पलट गया..."}
              className={`${field} min-h-[50dvh] resize-y bg-background text-[17px] leading-[1.75]`} />
            <div className="mt-1 flex items-start justify-between gap-3">
              <p className={`min-w-0 truncate text-xs ${headlineTooLong ? "font-semibold text-signal" : "text-muted"}`}>
                {parts.headline ? `Heading: ${parts.headline.length}/${LIMITS.headline}` : "No heading yet"}
              </p>
              <Counter value={draft.body} max={LIMITS.body} id="body-count" />
            </div>
          </Section>

          <Section title="Photos & videos" hint="(optional)">
            <VisualPicker items={files} onAdd={addFiles} onRemove={removeFile} />
            {refused && <p role="alert" className="mt-2 text-sm font-semibold text-red-800">Not added. {refused}</p>}
            <p className={help}>Up to 5 GB each. They upload after you tap Send. Large videos can also go by FTP with the slug.</p>
          </Section>
          </fieldset>

          <Section title="Slug preview" hint="(the office's date is used)">
            {preview.slug ? (
              <>
                <p className="break-all rounded-lg bg-background px-3 py-2.5 font-mono text-[15px] font-semibold text-foreground">{preview.slug}</p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button type="button" onClick={() => void copySlug(preview.slug ?? "")}
                    className="min-h-11 rounded-xl border border-border bg-card px-4 text-sm font-bold text-brand press-effect">Copy slug</button>
                  <p role="status" className="text-sm text-muted">
                    {copyState === "copied" ? "Slug copied." : copyState === "failed" ? "Could not copy. Select the slug above and copy it by hand." : ""}
                  </p>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">{preview.note}</p>
            )}
          </Section>

          {feedback?.kind === "error" && (
            <div ref={feedbackRef} tabIndex={-1} role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-3 outline-none">
              <p className="text-[15px] font-black text-red-900">Not sent — try again</p>
              <p className="mt-0.5 text-sm text-red-900">{feedback.message}</p>
            </div>
          )}

          <div>
            <button type="submit" disabled={!ready || sending} aria-describedby="send-help"
              className={`flex min-h-13 w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[16px] font-bold transition-colors press-effect ${ready && !sending ? "bg-signal text-white" : "cursor-not-allowed bg-border text-muted"}`}>
              {sending ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-muted/30 border-t-muted" aria-hidden="true" />
                  {slow ? "Still sending, slow network…" : "Sending…"}
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" /> Send to the office
                </>
              )}
            </button>
            <p id="send-help" className="mt-2 text-center text-xs text-muted">{sendHelp}</p>
          </div>
        </form>
      </div>
    </div>
  );
}

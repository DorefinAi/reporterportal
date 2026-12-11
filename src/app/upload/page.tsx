"use client";


import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { AudioPicker, type Attachment, VisualPicker, toAttachment } from "@/components/send/MediaPicker";
import { useApp } from "@/components/AppShell";
import StoryCard from "@/components/StoryCard";
import { DEMO_REPORTERS } from "@/lib/reporters";
import { type Draft, LIMITS, splitStory, STORY_TYPES, STORY_TYPE_HINTS, clearDraft, emptyDraft, loadDraft, sameDraft, saveDraft } from "@/lib/portal";


type Feedback = { kind: "sent"; clientId: string; headline: string; files: number } | { kind: "error"; message: string } | null;

const field =
  "w-full rounded-xl border border-border bg-card px-3 py-3 text-[16px] outline-none transition-colors focus:border-brand placeholder:text-muted";
const labelCls = "mb-1.5 block text-sm font-bold text-foreground";

function Section({ title, hint, htmlFor, children }: { title: string; hint?: string; htmlFor?: string; children: React.ReactNode }) {
  const Title = htmlFor ? "label" : "h2";
  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-xs">
      <Title {...(htmlFor ? { htmlFor } : {})} className="mb-3 block text-[15px] font-black text-brand">
        {title} {hint && <span className="text-xs font-semibold text-muted">{hint}</span>}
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
  const { userId, sendStory, stories, profile, live } = useApp();
  // AppShell only renders pages in the browser after login, so reading storage here is safe.
  const [draft, setDraft] = useState<Draft>(() => {
    const d = loadDraft(userId);
    if (d.reporter_name) return d;
    const me = DEMO_REPORTERS.find((n) => n.toLowerCase() === profile.name.trim().toLowerCase());
    return me ? { ...d, reporter_name: me } : d;
  });
  const [files, setFiles] = useState<Attachment[]>([]);
  const filesRef = useRef(files);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  useEffect(() => () => filesRef.current.forEach((a) => URL.revokeObjectURL(a.url)), []);
  const addFiles = (list: File[], recorded = false) => setFiles((f) => [...f, ...list.map((x) => toAttachment(x, recorded))]);
  const removeFile = (id: string) => setFiles((f) => f.filter((a) => (a.id === id ? (URL.revokeObjectURL(a.url), false) : true)));
  const visuals = files.filter((a) => a.kind !== "audio");
  const audios = files.filter((a) => a.kind === "audio");
  /** The latest draft, for comparing after an await */
  const draftRef = useRef(draft);
  const [sending, setSending] = useState(false);
  const [slow, setSlow] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [kept, setKept] = useState(true);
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
    if (feedback) feedbackRef.current?.focus();
  }, [feedback]);

  // Every change is kept on this phone at once (with its client_id), so a reload or a dropped network loses nothing.
  const replaceDraft = (next: Draft) => {
    draftRef.current = next;
    setDraft(next);
    return saveDraft(userId, next);
  };

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setKept(replaceDraft({ ...draftRef.current, [key]: value }));
    setFeedback((f) => (f?.kind === "error" ? null : f));
  };

  const parts = splitStory(draft.body);
  const ready = parts.headline !== "" && parts.headline.length <= LIMITS.headline;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setFeedback(null);
    const sent = draftRef.current;
    try {
      const split = splitStory(sent.body);
      await sendStory({ ...sent, headline: split.headline, body: split.body || split.headline });
      // Stored. Start a new draft with a new client_id, so the sent one can never go again as "Sent".
      const fresh = emptyDraft();
      if (sameDraft(draftRef.current, sent)) {
        draftRef.current = fresh;
        setDraft(fresh);
        // If the browser will not delete the old copy, overwrite it with the empty one.
        if (!clearDraft(userId)) saveDraft(userId, fresh);
      } else {
        // Changed while sending (the form is locked, so only in theory): keep the text under a new client_id.
        replaceDraft({ ...draftRef.current, client_id: fresh.client_id });
      }
      setFeedback({ kind: "sent", clientId: sent.client_id, headline: split.headline, files: filesRef.current.length });
      filesRef.current.forEach((a) => URL.revokeObjectURL(a.url));
      setFiles([]);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setFeedback({ kind: "error", message: err instanceof Error ? err.message : "Not sent — try again. Your story is kept on this phone." });
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const sentStory = feedback?.kind === "sent" ? stories.find((s) => s.client_id === feedback.clientId) : undefined;

  return (
    <div className="pb-8">
      <header className="sticky top-0 z-40 border-b border-border bg-background px-4 py-5 md:px-12">
        <h1 className="text-[24px] font-black leading-tight tracking-[-0.03em] text-brand">Send a story</h1>
        <p className="mt-0.5 text-sm text-muted">Story, photos, video and audio for the office.</p>
      </header>

      <div className="mx-auto max-w-2xl space-y-6 px-4 pb-12 pt-6 md:max-w-3xl md:px-12">
        {feedback?.kind === "sent" && (
          <div ref={feedbackRef} tabIndex={-1} role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 outline-none">
            <p className="text-lg font-black text-emerald-900">Sent</p>
            {sentStory ? (
              <div className="mt-1 rounded-xl bg-card px-3">
                <StoryCard story={sentStory} fallbackFolder={profile.ftp_folder} />
              </div>
            ) : (
              <p className="mt-1 text-sm text-emerald-900">“{feedback.headline}” is stored. Its slug appears in My stories in about a minute.</p>
            )}
            {feedback.files > 0 && (
              <p className="mt-2 text-sm text-emerald-900">{live ? `Send your ${feedback.files} file(s) by FTP with the slug.` : `${feedback.files} file(s) added to the demo story.`}</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/" className="flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-bold text-white press-effect">My stories</Link>
              <button type="button" onClick={() => setFeedback(null)} className="min-h-11 rounded-xl border border-border bg-card px-4 text-sm font-bold text-brand press-effect">Write another</button>
            </div>
          </div>
        )}

        {!live && (
          <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-bold text-amber-900">
            Demo mode — nothing reaches the office
          </p>
        )}

        <form onSubmit={send} className="space-y-6" noValidate aria-busy={sending}>
          {/* Locked while sending, so what is stored is exactly what was on screen */}
          <fieldset disabled={sending} className="min-w-0 space-y-6 border-0 p-0">
          <Section title="Slug" hint="(optional)" htmlFor="slug-subject">
            <input id="slug-subject" type="text" value={draft.slug_subject} maxLength={LIMITS.slugSubject} lang="en" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
              onChange={(e) => update("slug_subject", e.target.value)} placeholder="e.g. TANKER OVERTURN" className={`${field} font-semibold uppercase`} aria-describedby="slug-count" />
            <Counter value={draft.slug_subject} max={LIMITS.slugSubject} id="slug-count" />
          </Section>

          {live ? (
            <Section title="Reporter">
              <p className="text-base font-semibold text-foreground">{profile.name}</p>
              <p className="mt-1 text-xs text-muted">The office records the story under your login.</p>
            </Section>
          ) : (
            <Section title="Reporter" htmlFor="reporter">
              <select id="reporter" value={draft.reporter_name} onChange={(e) => update("reporter_name", e.target.value)} className={`${field} min-h-12 appearance-auto`}>
                <option value="">Choose the reporter</option>
                {DEMO_REPORTERS.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </Section>
          )}

          <Section title="Story" hint="*" htmlFor="body">
            <p id="body-help" className="-mt-1 mb-2 text-xs text-muted">Write the heading on the first line, leave one empty line, then the story.</p>
            <textarea id="body" required value={draft.body} maxLength={LIMITS.body} rows={12} aria-describedby="body-help body-count"
              onChange={(e) => update("body", e.target.value)} placeholder={"ट्रक पलटा, हाईवे पर लंबा जाम\n\nसुबह 8 बजे इंदौर रोड पर एक तेल टैंकर पलट गया..."}
              className={`${field} min-h-[50dvh] resize-y bg-background text-[17px] leading-[1.75]`} />
            <div className="mt-1 flex items-start justify-between gap-3">
              <p className={`min-w-0 truncate text-xs ${parts.headline.length > LIMITS.headline ? "font-semibold text-signal" : "text-muted"}`}>
                {parts.headline ? `Heading: ${parts.headline.length}/${LIMITS.headline}` : "No heading yet"}
              </p>
              <Counter value={draft.body} max={LIMITS.body} id="body-count" />
            </div>
          </Section>

          {live ? (
            <Section title="Photos, videos & audio">
              <p className="text-sm text-foreground">Send photos, videos and audio by FTP to your district folder, under the slug shown after you send the story.</p>
            </Section>
          ) : (
            <>
              <Section title="Photos & videos" hint={visuals.length ? `(${visuals.length})` : "(optional)"}>
                <VisualPicker items={visuals} onAdd={(f) => addFiles(f)} onRemove={removeFile} />
              </Section>

              <Section title="Audio" hint={audios.length ? `(${audios.length})` : "(optional)"}>
                <AudioPicker items={audios} onAdd={addFiles} onRemove={removeFile} />
              </Section>
            </>
          )}

          <Section title="Details">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="story-type" className={labelCls}>Story type <span className="font-normal text-muted">(optional)</span></label>
                <select id="story-type" value={draft.story_type} onChange={(e) => update("story_type", e.target.value)} className={`${field} min-h-12 appearance-auto`}>
                  <option value="">Choose a type</option>
                  {STORY_TYPES.map((t) => <option key={t} value={t}>{STORY_TYPE_HINTS[t] ? `${t} (${STORY_TYPE_HINTS[t]})` : t}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="notes" className={labelCls}>Note for the desk <span className="font-normal text-muted">(optional)</span></label>
                <textarea id="notes" value={draft.notes} maxLength={LIMITS.notes} rows={1} aria-describedby="notes-count"
                  onChange={(e) => update("notes", e.target.value)} placeholder="Sources, timing…" className={`${field} min-h-12 resize-y leading-relaxed`} />
                <Counter value={draft.notes} max={LIMITS.notes} id="notes-count" />
              </div>
            </div>
          </Section>

          <button type="button" role="switch" aria-checked={draft.urgent} onClick={() => update("urgent", !draft.urgent)}
            className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border px-4 text-left press-effect ${draft.urgent ? "border-signal bg-red-50" : "border-border bg-card"}`}>
            <span>
              <span className={`block text-[15px] font-bold ${draft.urgent ? "text-signal" : "text-foreground"}`}>Urgent / breaking</span>
              <span className="block text-xs text-muted">The desk sees it first.</span>
            </span>
            <span aria-hidden="true" className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${draft.urgent ? "bg-signal" : "bg-border"}`}>
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-[left] ${draft.urgent ? "left-6" : "left-1"}`} />
            </span>
          </button>

          </fieldset>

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
            <p id="send-help" className="mt-2 text-center text-xs text-muted" aria-live="polite">
              {sending
                ? "Keep this page open. Tapping again will not send it twice."
                : !ready
                  ? parts.headline.length > LIMITS.headline ? "The first line (heading) is too long." : "Write the heading and the story to send."
                  : kept
                    ? "Your story is kept on this phone until it is sent."
                    : "This browser is not keeping a copy. Don't close the page before it is sent."}
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}

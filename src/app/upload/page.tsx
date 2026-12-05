"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { useApp } from "@/components/AppShell";
import StoryCard from "@/components/StoryCard";
import { type Draft, LIMITS, STORY_TYPES, STORY_TYPE_HINTS, clearDraft, emptyDraft, loadDraft, sameDraft, saveDraft } from "@/lib/portal";

type Feedback = { kind: "sent"; clientId: string; headline: string } | { kind: "error"; message: string } | null;

const field =
  "w-full rounded-xl border border-border bg-card px-3 py-3 text-[16px] outline-none transition-colors focus:border-brand placeholder:text-muted";
const labelCls = "mb-1.5 block text-sm font-bold text-foreground";

function Counter({ value, max, id }: { value: string; max: number; id: string }) {
  const near = value.length > max * 0.9;
  return <p id={id} className={`mt-1 text-right text-xs ${near ? "font-semibold text-signal" : "text-muted"}`}>{value.length}/{max}</p>;
}

export default function SendStoryPage() {
  const { userId, sendStory, stories, profile, live } = useApp();
  // AppShell only renders pages in the browser after login, so reading storage here is safe.
  const [draft, setDraft] = useState<Draft>(() => loadDraft(userId));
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

  const ready = draft.headline.trim() !== "" && draft.body.trim() !== "";

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setFeedback(null);
    const sent = draftRef.current;
    try {
      await sendStory(sent);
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
      setFeedback({ kind: "sent", clientId: sent.client_id, headline: sent.headline.trim() });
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
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 px-4 py-4 backdrop-blur-lg">
        <h1 className="text-[24px] font-black leading-tight tracking-[-0.03em] text-brand">Send a story</h1>
        <p className="mt-0.5 text-sm text-muted">Text only. Your video goes to FTP once the slug shows.</p>
      </header>

      <div className="space-y-6 px-4 pt-5">
        {feedback?.kind === "sent" && (
          <div ref={feedbackRef} tabIndex={-1} role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 outline-none">
            <p className="text-lg font-black text-emerald-900">Sent ✓</p>
            {sentStory ? (
              <div className="mt-1 rounded-xl bg-card px-3">
                <StoryCard story={sentStory} fallbackFolder={profile.ftp_folder} />
              </div>
            ) : (
              <p className="mt-1 text-sm text-emerald-900">“{feedback.headline}” is stored. Its slug appears in My stories in about a minute.</p>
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
          <div>
            <label htmlFor="headline" className={labelCls}>Headline <span className="text-signal" aria-hidden="true">*</span></label>
            <input id="headline" type="text" required value={draft.headline} maxLength={LIMITS.headline} aria-describedby="headline-count"
              onChange={(e) => update("headline", e.target.value)} placeholder="क्या हुआ, कहाँ — एक पंक्ति में" className={`${field} font-semibold`} />
            <Counter value={draft.headline} max={LIMITS.headline} id="headline-count" />
          </div>

          <div>
            <label htmlFor="body" className={labelCls}>Story <span className="text-signal" aria-hidden="true">*</span></label>
            <textarea id="body" required value={draft.body} maxLength={LIMITS.body} rows={12} aria-describedby="body-count"
              onChange={(e) => update("body", e.target.value)} placeholder="पूरी खबर यहाँ लिखें: कौन, क्या, कब, कहाँ…"
              className={`${field} min-h-[50dvh] resize-y text-[17px] leading-[1.75]`} />
            <Counter value={draft.body} max={LIMITS.body} id="body-count" />
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor="story-type" className={labelCls}>Story type <span className="font-normal text-muted">(optional)</span></label>
              <select id="story-type" value={draft.story_type} onChange={(e) => update("story_type", e.target.value)} className={`${field} min-h-12 appearance-auto`}>
                <option value="">Choose a type</option>
                {STORY_TYPES.map((t) => <option key={t} value={t}>{STORY_TYPE_HINTS[t] ? `${t} (${STORY_TYPE_HINTS[t]})` : t}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="slug-subject" className={labelCls}>Slug keywords in English <span className="font-normal text-muted">(optional)</span></label>
              <input id="slug-subject" type="text" value={draft.slug_subject} maxLength={LIMITS.slugSubject} lang="en" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
                onChange={(e) => update("slug_subject", e.target.value)} placeholder="e.g. tanker overturn" className={field} aria-describedby="slug-help" />
              <p id="slug-help" className="mt-1 text-xs text-muted">Two or three words the office can use in the slug.</p>
            </div>
          </div>

          <div>
            <label htmlFor="notes" className={labelCls}>Note for the desk <span className="font-normal text-muted">(optional)</span></label>
            <textarea id="notes" value={draft.notes} maxLength={LIMITS.notes} rows={3} aria-describedby="notes-count"
              onChange={(e) => update("notes", e.target.value)} placeholder="Sources, timing, what video is coming…" className={`${field} resize-y leading-relaxed`} />
            <Counter value={draft.notes} max={LIMITS.notes} id="notes-count" />
          </div>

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
                  ? "Write a headline and the story to send."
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

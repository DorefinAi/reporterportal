"use client";


import { useEffect, useState } from "react";
import { Check, Copy, Hourglass } from "lucide-react";
import { type Submission, type Tone, expectsSlug, statusLabel, timeAgo, wantsFootage } from "@/lib/portal";

const toneStyle: Record<Tone, string> = {
  waiting: "bg-amber-50 text-amber-900 ring-amber-200",
  progress: "bg-sky-50 text-sky-900 ring-sky-200",
  attention: "bg-orange-50 text-orange-900 ring-orange-300",
  good: "bg-emerald-50 text-emerald-900 ring-emerald-200",
  stopped: "bg-red-50 text-red-900 ring-red-200",
};

/** Clipboard API where allowed (https), else the old select-and-copy. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function SlugPanel({ slug, folder }: { slug: string; folder: string | null }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(null), 2500);
    return () => window.clearTimeout(t);
  }, [copied]);

  return (
    <div className="mt-3 rounded-xl bg-brand p-3 text-white">
      <p className="text-[13px] font-semibold text-white/80">Upload your video to FTP with this slug:</p>
      <p className="mt-1 break-all font-mono text-[17px] font-bold leading-snug tracking-tight select-all">{slug}</p>
      {folder && <p className="mt-1.5 text-[13px] text-white/80">Folder: <span className="font-semibold text-white">{folder}</span> (today&apos;s date folder, as usual)</p>}
      <button
        type="button"
        onClick={async () => setCopied((await copyText(slug)) ? "yes" : "no")}
        className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-bold text-brand press-effect"
      >
        {copied === "yes" ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
        {copied === "yes" ? "Slug copied" : "Copy slug"}
      </button>
      <p className="sr-only" aria-live="polite">{copied === "yes" ? "Slug copied" : copied === "no" ? "Could not copy. Press and hold the slug to copy it." : ""}</p>
      {copied === "no" && <p className="mt-2 text-xs text-white/85">Could not copy. Press and hold the slug to copy it.</p>}
    </div>
  );
}

export default function StoryCard({ story, fallbackFolder }: { story: Submission; fallbackFolder: string | null }) {
  const { text, tone } = statusLabel(story.status, story.status_note);
  const slug = story.slug?.trim() || null;
  return (
    <article className="py-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-md px-2 py-1 text-xs font-bold ring-1 ring-inset ${toneStyle[tone]}`}>{text}</span>
        {story.urgent && <span className="rounded-md bg-signal px-2 py-1 text-xs font-bold text-white">Urgent</span>}
        <span className="ml-auto shrink-0 text-xs text-muted">
          {story.story_type ? `${story.story_type} · ` : ""}
          <time dateTime={story.created_at}>{timeAgo(story.created_at)}</time>
        </span>
      </div>
      <h3 className="mt-2 text-[16px] font-bold leading-snug text-foreground">{story.headline}</h3>
      {slug && wantsFootage(story.status) ? (
        <SlugPanel slug={slug} folder={story.ftp_folder?.trim() || fallbackFolder} />
      ) : slug ? (
        <p className="mt-2 text-xs text-muted">Slug: <span className="font-mono">{slug}</span></p>
      ) : expectsSlug(story.status) ? (
        <p className="mt-2 flex items-center gap-1.5 text-[13px] text-muted">
          <Hourglass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> The slug appears here in about a minute.
        </p>
      ) : null}
    </article>
  );
}

"use client";

import { CheckCircle2, Play, RotateCw, X } from "lucide-react";
import { type Attachment, fileSize } from "@/components/send/MediaPicker";

export interface UploadJob {
  key: string;
  submissionId: string;
  /** The story's heading, to show which story the file belongs to. */
  headline: string;
  att: Attachment;
  state: "waiting" | "sending" | "sent" | "failed";
  /** Bytes the Worker has (or is receiving) so far. */
  sent: number;
  error: string | null;
  /** False when Retry can never work (the file is refused); then only Remove is offered. */
  canRetry: boolean;
  /** The Worker's upload id, once given: a Retry carries on from it instead of starting again. */
  uploadId: string | null;
}

export const jobActive = (j: UploadJob) => j.state === "waiting" || j.state === "sending";

export function UploadList({ jobs, onRetry, onRemove, onClear }: {
  jobs: UploadJob[];
  onRetry: (key: string) => void;
  onRemove: (key: string) => void;
  onClear: () => void;
}) {
  if (jobs.length === 0) return null;
  const busy = jobs.some(jobActive);
  const failed = jobs.filter((j) => j.state === "failed").length;
  const sent = jobs.filter((j) => j.state === "sent").length;
  return (
    <section aria-labelledby="uploads-title" className="rounded-2xl border border-border bg-card p-4 shadow-xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="uploads-title" className="text-[15px] font-black text-brand">Photos & videos to the office</h2>
        {!busy && (
          <button type="button" onClick={onClear} className="min-h-11 px-2 text-sm font-semibold text-muted underline">
            Clear list
          </button>
        )}
      </div>
      <p role="status" className={`mb-3 text-sm ${busy ? "font-bold text-signal" : failed ? "font-bold text-red-800" : "text-emerald-800"}`}>
        {busy
          ? `Uploading ${sent} of ${jobs.length} sent. Keep the portal open until all are sent.`
          : failed
            ? `${failed} not sent. Tap Retry, or send ${failed === 1 ? "it" : "them"} by FTP.`
            : "All sent. The office saves them with the story."}
      </p>
      <ul className="space-y-2.5">
        {jobs.map((j) => {
          const pct = j.att.file.size > 0 ? Math.min(100, Math.round((j.sent / j.att.file.size) * 100)) : 0;
          return (
            <li key={j.key} className="flex items-center gap-3 rounded-xl border border-border bg-background p-2">
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-brand-light">
                {j.att.kind === "image"
                  ? <img src={j.att.url} alt="" className="h-full w-full object-cover" />
                  : <video src={j.att.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />}
                {j.att.kind === "video" && (
                  <span className="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-foreground/75 text-card" aria-hidden="true"><Play size={10} /></span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{j.att.file.name}</p>
                <p className="truncate text-xs text-muted">{fileSize(j.att.file.size)} · {j.headline}</p>
                {j.state === "sending" || j.state === "waiting" ? (
                  <div className="mt-1.5">
                    <div className="h-2 overflow-hidden rounded-full bg-border" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${j.att.file.name} uploaded`}>
                      <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="mt-0.5 text-xs text-muted">{j.state === "waiting" ? "Waiting…" : `${pct}% · ${fileSize(j.sent)} of ${fileSize(j.att.file.size)}`}</p>
                  </div>
                ) : j.state === "sent" ? (
                  <p className="mt-1 flex items-center gap-1 text-xs font-bold text-emerald-800"><CheckCircle2 size={14} aria-hidden="true" /> Sent</p>
                ) : (
                  <p className="mt-1 text-xs font-semibold text-red-800">{j.error}</p>
                )}
              </div>
              {j.state === "failed" && (
                <div className="flex shrink-0 flex-col gap-1.5">
                  {j.canRetry && (
                    <button type="button" onClick={() => onRetry(j.key)}
                      className="flex min-h-11 items-center gap-1 rounded-xl border border-border bg-card px-3 text-sm font-bold text-brand press-effect">
                      <RotateCw size={14} aria-hidden="true" /> Retry
                    </button>
                  )}
                  <button type="button" onClick={() => onRemove(j.key)} aria-label={`Remove ${j.att.file.name} from the list`}
                    className="flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold text-muted press-effect">
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

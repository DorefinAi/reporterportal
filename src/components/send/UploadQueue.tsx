"use client";

// The files on their way to the office, kept above the pages (in AppShell), so moving from Send to Profile and back
// neither stops an upload nor hides it. One file is sent at a time. On other pages a strip says what is still going on.

import { createContext, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Attachment } from "@/components/send/MediaPicker";
import { type UploadJob, jobActive } from "@/components/send/UploadList";
import { supabase } from "@/lib/supabase";
import { UploadError, uploadFile } from "@/lib/uploads";

interface UploadQueue {
  jobs: UploadJob[];
  /** Queues the story's files and starts sending. The queue now owns the files' preview URLs. */
  add: (submissionId: string, headline: string, files: Attachment[]) => void;
  retry: (key: string) => void;
  remove: (key: string) => void;
  /** Removes every job that is not waiting or sending. */
  clearFinished: () => void;
}

const QueueContext = createContext<UploadQueue | null>(null);

export function useUploads(): UploadQueue {
  const q = useContext(QueueContext);
  if (!q) throw new Error("useUploads must be used inside UploadQueueProvider");
  return q;
}

export function UploadQueueProvider({ children }: { children: React.ReactNode }) {
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const jobsRef = useRef<UploadJob[]>([]);
  const uploading = useRef(false);
  /** Stops the running upload when the queue goes away (sign out, another reporter signs in). */
  const stop = useRef<AbortController | null>(null);
  const gone = useRef(false);

  // Plain functions: the React Compiler memoizes them (pump calls itself, which manual useCallback cannot express).
  const change = (f: (js: UploadJob[]) => UploadJob[]) => {
    jobsRef.current = f(jobsRef.current);
    setJobs(jobsRef.current);
  };
  const patch = (key: string, p: Partial<UploadJob>) => change((js) => js.map((j) => (j.key === key ? { ...j, ...p } : j)));

  useEffect(() => {
    // Made here, not at first render, so React's dev-mode mount-unmount-mount does not leave it already stopped.
    const controller = new AbortController();
    stop.current = controller;
    gone.current = false;
    return () => {
      gone.current = true;
      controller.abort();
      jobsRef.current.forEach((j) => URL.revokeObjectURL(j.att.url));
    };
  }, []);

  /** Sends the next waiting file, then the one after, until none is waiting. */
  const pump = () => {
    if (uploading.current || gone.current) return;
    const next = jobsRef.current.find((j) => j.state === "waiting");
    if (!next) return;
    uploading.current = true;
    patch(next.key, { state: "sending", error: null });
    let shown = 0;
    void (async () => {
      try {
        await uploadFile({
          submissionId: next.submissionId,
          file: next.att.file,
          uploadId: next.uploadId,
          signal: stop.current?.signal,
          token: async () => (await supabase().auth.getSession()).data.session?.access_token ?? null,
          onUploadId: (id) => patch(next.key, { uploadId: id }),
          onProgress: (n) => {
            // At most four screen updates a second.
            const t = Date.now();
            if (t - shown < 250) return;
            shown = t;
            patch(next.key, { sent: n });
          },
        });
        patch(next.key, { state: "sent", sent: next.att.file.size });
      } catch (err) {
        if (!(err instanceof UploadError)) console.error("upload: unexpected failure", err);
        const e = err instanceof UploadError ? err : new UploadError("Not sent. Tap Retry.", true);
        patch(next.key, { state: "failed", error: e.message, canRetry: e.retry });
      } finally {
        uploading.current = false;
        pump();
      }
    })();
  };

  const add = (submissionId: string, headline: string, files: Attachment[]) => {
    change((js) => [
      ...js,
      ...files.map((att) => ({
        key: `${submissionId}:${att.id}`, submissionId, headline, att,
        state: "waiting" as const, sent: 0, error: null, canRetry: true, uploadId: null,
      })),
    ]);
    pump();
  };
  const retry = (key: string) => {
    patch(key, { state: "waiting", error: null });
    pump();
  };
  const drop = (keep: (j: UploadJob) => boolean) =>
    change((js) => js.filter((j) => (keep(j) ? true : (URL.revokeObjectURL(j.att.url), false))));
  const remove = (key: string) => drop((j) => j.key !== key);
  const clearFinished = () => drop(jobActive);

  const busy = jobs.some(jobActive);
  // Closing or reloading the page stops an upload: ask first (where the browser allows it).
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  return <QueueContext.Provider value={{ jobs, add, retry, remove, clearFinished }}>{children}</QueueContext.Provider>;
}

/** On pages other than Send: a strip while files are going or have failed, with a link back to the list. */
export function UploadStrip() {
  const { jobs } = useUploads();
  const pathname = usePathname();
  if (pathname === "/" || pathname === "/upload") return null;
  const active = jobs.filter(jobActive);
  const failed = jobs.filter((j) => j.state === "failed").length;
  if (active.length === 0 && failed === 0) return null;
  const total = active.reduce((n, j) => n + j.att.file.size, 0);
  const sent = active.reduce((n, j) => n + j.sent, 0);
  const pct = total > 0 ? Math.floor((sent / total) * 100) : 0;
  const text =
    active.length > 0
      ? `Sending ${active.length === 1 ? "1 file" : `${active.length} files`} to the office (${pct}%). Keep the portal open.`
      : `${failed === 1 ? "1 file was" : `${failed} files were`} not sent.`;
  return (
    <div role="status" className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 md:mx-12">
      <span>{text}</span>
      <Link href="/" className="min-h-11 content-center px-2 font-bold underline">
        {active.length > 0 ? "See uploads" : "Retry on Send"}
      </Link>
    </div>
  );
}

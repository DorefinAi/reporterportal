"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Mic, Music, Play, Square, Upload, X } from "lucide-react";

export interface Attachment { id: string; file: File; url: string; kind: "image" | "video" | "audio"; recorded?: boolean }

const kindOf = (f: File): Attachment["kind"] => (f.type.startsWith("video") ? "video" : f.type.startsWith("audio") ? "audio" : "image");
let seq = 0;
export const toAttachment = (file: File, recorded = false): Attachment => ({ id: `a${++seq}`, file, url: URL.createObjectURL(file), kind: kindOf(file), ...(recorded ? { recorded: true } : {}) });

export function fileSize(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function RemoveBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground/75 text-card press-effect">
      <X size={14} aria-hidden="true" />
    </button>
  );
}

export function VisualPicker({ items, onAdd, onRemove }: { items: Attachment[]; onAdd: (f: File[]) => void; onRemove: (id: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div className="space-y-3">
      <button type="button" onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); onAdd(Array.from(e.dataTransfer.files).filter((f) => /^(image|video)\//.test(f.type))); }}
        className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors press-effect ${over ? "border-brand bg-brand-light" : "border-border bg-background"}`}>
        <ImagePlus className="h-7 w-7 text-brand" aria-hidden="true" />
        <span className="text-[15px] font-bold text-brand">Add photos or videos</span>
        <span className="text-xs text-muted">Choose several at once — you can add more later</span>
      </button>
      <input ref={input} type="file" accept="image/*,video/*" multiple hidden aria-label="Add photos or videos"
        onChange={(e) => { onAdd(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      {items.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {items.map((a) => (
            <li key={a.id} className="relative aspect-square overflow-hidden rounded-xl border border-border bg-brand-light">
              {a.kind === "image"
                ? <img src={a.url} alt={a.file.name} className="h-full w-full object-cover" />
                : <video src={a.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />}
              {a.kind === "video" && (
                <span className="absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-foreground/75 text-card" aria-hidden="true"><Play size={12} /></span>
              )}
              <span className="absolute right-1.5 top-1.5"><RemoveBtn onClick={() => onRemove(a.id)} label={`Remove ${a.file.name}`} /></span>
              <span className="absolute inset-x-0 bottom-0 bg-foreground/60 px-1.5 py-0.5 text-[11px] font-semibold text-card">{fileSize(a.file.size)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AudioPicker({ items, onAdd, onRemove }: { items: Attachment[]; onAdd: (f: File[], recorded?: boolean) => void; onRemove: (id: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  useEffect(() => {
    if (!recording) return;
    const t = window.setInterval(() => setSecs((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [recording]);
  useEffect(() => () => rec.current?.stream.getTracks().forEach((t) => t.stop()), []);

  const start = async () => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMicError("This browser cannot record. Upload an audio file instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = r.mimeType || "audio/webm";
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        const stamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        onAdd([new File(chunks, `Recording ${stamp}.${ext}`, { type })], true);
      };
      rec.current = r;
      r.start();
      setSecs(0);
      setRecording(true);
    } catch {
      setMicError("Microphone is blocked. Allow it in the browser settings, or upload a file.");
    }
  };
  const stop = () => { rec.current?.stop(); rec.current = null; setRecording(false); };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => input.current?.click()} disabled={recording}
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-background text-sm font-bold text-brand press-effect disabled:opacity-50">
          <Upload size={16} aria-hidden="true" /> Upload audio
        </button>
        {recording ? (
          <button type="button" onClick={stop} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-signal text-sm font-bold text-card press-effect">
            <span className="relative flex h-2.5 w-2.5" aria-hidden="true"><span className="absolute h-full w-full animate-ping rounded-full bg-card opacity-75" /><span className="relative h-2.5 w-2.5 rounded-full bg-card" /></span>
            <Square size={14} aria-hidden="true" /> Stop · {mmss(secs)}
          </button>
        ) : (
          <button type="button" onClick={start} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-signal bg-card text-sm font-bold text-signal press-effect">
            <Mic size={16} aria-hidden="true" /> Record
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="audio/*" multiple hidden aria-label="Upload audio"
        onChange={(e) => { onAdd(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      {micError && <p role="alert" className="text-sm font-semibold text-signal">{micError}</p>}
      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((a) => (
            <li key={a.id} className="rounded-xl border border-border bg-background p-2.5">
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-light text-brand" aria-hidden="true">{a.recorded ? <Mic size={15} /> : <Music size={15} />}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold text-foreground">{a.file.name}</span>
                  <span className="block text-xs text-muted">{fileSize(a.file.size)}</span>
                </span>
                <RemoveBtn onClick={() => onRemove(a.id)} label={`Remove ${a.file.name}`} />
              </div>
              <audio src={a.url} controls preload="metadata" className="mt-2 h-9 w-full" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

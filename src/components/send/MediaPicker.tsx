"use client";

import { useRef, useState } from "react";
import { ImagePlus, Play, X } from "lucide-react";

export interface Attachment { id: string; file: File; url: string; kind: "image" | "video" }

const kindOf = (f: File): Attachment["kind"] => (f.type.startsWith("video") ? "video" : "image");
let seq = 0;
export const toAttachment = (file: File): Attachment => ({ id: `a${++seq}`, file, url: URL.createObjectURL(file), kind: kindOf(file) });

export function fileSize(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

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

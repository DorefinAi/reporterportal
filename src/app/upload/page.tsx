"use client";

import { useState, useRef } from "react";
import { X, Send, CheckCircle2, Image as ImageIcon, Plus, ShieldCheck, MapPin } from "lucide-react";
import { useApp } from "@/components/AppShell";

const TAG_OPTIONS = [
  "Breaking News",
  "Politics",
  "NEET Protest",
  "Local",
  "Environment",
  "Sports",
  "Crime",
  "Education",
  "Health",
  "Other",
];

interface FormData {
  headline: string;
  description: string;
  image: File | null;
  imagePreview: string;
  comments: string;
  tags: string[];
}

const emptyForm: FormData = {
  headline: "",
  description: "",
  image: null,
  imagePreview: "",
  comments: "",
  tags: [],
};

export default function UploadPage() {
  const { submitReport, live } = useApp();
  const [form, setForm] = useState<FormData>(emptyForm);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [customTag, setCustomTag] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const update = <K extends keyof FormData>(key: K, value: FormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const toggleTag = (tag: string) => {
    if (tag === "Other") {
      setShowCustomInput(!showCustomInput);
      return;
    }
    setForm((prev) => ({
      ...prev,
      tags: prev.tags.includes(tag)
        ? prev.tags.filter((t) => t !== tag)
        : [...prev.tags, tag],
    }));
  };

  const addCustomTag = () => {
    const trimmed = customTag.trim();
    if (trimmed && !form.tags.includes(trimmed)) {
      setForm((prev) => ({ ...prev, tags: [...prev.tags, trimmed] }));
      setCustomTag("");
    }
  };

  const removeTag = (tag: string) => {
    setForm((prev) => ({ ...prev, tags: prev.tags.filter((t) => t !== tag) }));
  };

  const handleImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const preview = URL.createObjectURL(file);
    update("image", file);
    update("imagePreview", preview);
  };

  const removeImage = () => {
    if (form.imagePreview) URL.revokeObjectURL(form.imagePreview);
    update("image", null);
    update("imagePreview", "");
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleSubmit = async () => {
    if (!form.headline.trim() || !form.description.trim()) return;

    setSubmitting(true);
    setError("");
    try {
      await submitReport(
        { headline: form.headline, description: form.description, comments: form.comments, tags: form.tags, file: form.image, preview: form.imagePreview || null },
        setProgress
      );
    } catch (err) {
      // The form stays filled in, so nothing typed is lost
      setError(err instanceof Error ? err.message : "Could not send the report. Try again.");
      setSubmitting(false);
      setProgress(null);
      return;
    }

    setSubmitting(false);
    setProgress(null);
    setSubmitted(true);

    // Reset form after brief success flash
    setTimeout(() => {
      setSubmitted(false);
      // With the backend the photo stays on show in the report list for this session
      if (form.imagePreview && !live) URL.revokeObjectURL(form.imagePreview);
      setForm(emptyForm);
      setCustomTag("");
      setShowCustomInput(false);
      if (fileRef.current) fileRef.current.value = "";
    }, 1800);
  };

  const canSubmit =
    form.headline.trim().length > 0 &&
    form.description.trim().length > 0 &&
    !submitting;

  return (
    <div className="hide-scrollbar min-h-dvh flex flex-col">
      <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-lg border-b border-border px-5 py-4">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-signal">New report</p>
        <h1 className="mt-1 text-2xl font-black tracking-[-0.03em] text-brand">Help the newsroom act on what you saw.</h1>
      </header>

      {/* Success Overlay */}
      {submitted && (
        <div className="fixed inset-0 z-50 bg-white/95 flex flex-col items-center justify-center gap-4 animate-in fade-in duration-200">
          <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center">
            <CheckCircle2 className="w-10 h-10 text-green-600" />
          </div>
          <div className="text-center">
            <p className="text-lg font-extrabold">Report received</p>
            <p className="text-sm text-muted mt-1">It is now waiting for editorial review.</p>
          </div>
        </div>
      )}

      {/* Form */}
      <div className="flex-1 px-5 py-6 space-y-7">
        <section className="rounded-2xl border border-border bg-card p-4">
          <div className="flex gap-3"><ShieldCheck className="h-5 w-5 shrink-0 text-brand" /><div><h2 className="text-sm font-bold">Make your report useful</h2><p className="mt-1 text-xs leading-relaxed text-muted">State what happened, where it happened, and what you personally observed. Editors may follow up before publishing.</p></div></div>
        </section>
        <div className="flex items-center gap-2 text-xs font-bold text-muted"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-white">1</span> Story details <span className="h-px flex-1 bg-border" /><span className="flex h-6 w-6 items-center justify-center rounded-full border border-border">2</span> Evidence</div>
        {/* Headline */}
        <div>
          <label className="text-xs font-bold text-muted mb-1.5 block uppercase tracking-wider">
            Headline <span className="text-brand">*</span>
          </label>
          <input
            type="text"
            value={form.headline}
            onChange={(e) => update("headline", e.target.value)}
            placeholder="What happened? Keep it factual."
            maxLength={120}
            className="w-full bg-card border border-border rounded-xl px-3 py-3 text-sm font-semibold outline-none focus:border-brand transition-colors placeholder:text-muted/50"
          />
          <p className="text-[10px] text-muted mt-1 text-right">{form.headline.length}/120</p>
        </div>

        {/* Description */}
        <div>
          <label className="text-xs font-bold text-muted mb-1.5 block uppercase tracking-wider">
            Description <span className="text-brand">*</span>
          </label>
          <textarea
            value={form.description}
            onChange={(e) => update("description", e.target.value)}
            placeholder="Include what happened, who was involved, when and where. Share only what you can stand behind."
            rows={5}
            maxLength={2000}
            className="w-full bg-card border border-border rounded-xl px-3 py-3 text-sm outline-none focus:border-brand transition-colors placeholder:text-muted/50 resize-none"
          />
          <p className="text-[10px] text-muted mt-1 text-right">{form.description.length}/2000</p>
        </div>

        {/* Image Upload (Optional) */}
        <div>
          <label className="text-xs font-bold text-muted mb-1.5 block uppercase tracking-wider">
            Evidence <span className="text-muted/60 font-normal">(optional)</span>
          </label>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handleImage}
            className="hidden"
          />
          {form.imagePreview ? (
            <div className="relative rounded-xl overflow-hidden border border-border">
              <img
                src={form.imagePreview}
                alt="Preview"
                className="w-full h-48 object-cover"
              />
              <button
                onClick={removeImage}
                className="absolute top-2 right-2 w-7 h-7 bg-black/60 rounded-full flex items-center justify-center press-effect"
              >
                <X className="w-4 h-4 text-white" />
              </button>
              <div className="absolute bottom-2 left-2 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full font-medium">
                {form.image?.name}
              </div>
            </div>
          ) : (
            <button
              onClick={() => fileRef.current?.click()}
              className="w-full border-2 border-dashed border-border rounded-xl py-6 flex flex-col items-center gap-2 press-effect hover:border-brand/40 transition-colors"
            >
              <div className="w-12 h-12 rounded-full bg-card border border-border flex items-center justify-center">
                <ImageIcon className="w-5 h-5 text-muted" />
              </div>
              <p className="text-xs font-semibold text-muted">Add a photo from the scene</p>
              <p className="text-[10px] text-muted/60">JPG or PNG, up to 10MB. Add only media you may share.</p>
            </button>
          )}
        </div>

        {/* Comments (Optional) */}
        <div>
          <label className="text-xs font-bold text-muted mb-1.5 block uppercase tracking-wider">
            Additional Notes <span className="text-muted/60 font-normal">(optional)</span>
          </label>
          <textarea
            value={form.comments}
            onChange={(e) => update("comments", e.target.value)}
            placeholder="Any extra context, sources, or notes for the editor..."
            rows={2}
            className="w-full bg-card border border-border rounded-xl px-3 py-3 text-sm outline-none focus:border-brand transition-colors placeholder:text-muted/50 resize-none"
          />
        </div>

        {/* Tags */}
        <div>
          <label className="text-xs font-bold text-muted mb-2 block uppercase tracking-wider">
            Classification
          </label>

          {/* Selected Tags */}
          {form.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {form.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 text-xs font-semibold bg-brand text-white px-2.5 py-1 rounded-full"
                >
                  {tag}
                  <button onClick={() => removeTag(tag)} className="press-effect">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Tag Options */}
          <div className="flex flex-wrap gap-2">
            {TAG_OPTIONS.map((tag) => {
              const selected = form.tags.includes(tag);
              const isOther = tag === "Other";
              return (
                <button
                  key={tag}
                  onClick={() => toggleTag(tag)}
                  className={`text-xs font-semibold px-3 py-1.5 rounded-full press-effect transition-all ${
                    isOther
                      ? showCustomInput
                        ? "bg-brand text-white shadow-sm shadow-red-500/20"
                        : "bg-card text-muted border border-border border-dashed"
                      : selected
                      ? "bg-brand text-white shadow-sm shadow-red-500/20"
                      : "bg-card text-muted border border-border"
                  }`}
                >
                  {isOther && <Plus className="w-3 h-3 inline mr-0.5" />}
                  {tag}
                </button>
              );
            })}
          </div>

          {/* Custom Tag Input */}
          {showCustomInput && (
            <div className="mt-2.5 flex items-center gap-2">
              <input
                type="text"
                value={customTag}
                onChange={(e) => setCustomTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomTag();
                  }
                }}
                placeholder="Type a custom tag..."
                maxLength={30}
                className="flex-1 bg-card border border-border rounded-xl px-3 py-2 text-xs font-medium outline-none focus:border-brand transition-colors placeholder:text-muted/50"
              />
              <button
                onClick={addCustomTag}
                disabled={!customTag.trim()}
                className={`px-3 py-2 rounded-xl text-xs font-bold press-effect transition-colors ${
                  customTag.trim()
                    ? "bg-brand text-white"
                    : "bg-gray-100 text-gray-400"
                }`}
              >
                Add
              </button>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-800">
            {error}
          </p>
        )}

        {/* Submit Button */}
        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className={`w-full py-3.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all press-effect ${
            canSubmit
              ? "bg-brand text-white shadow-lg shadow-red-500/25"
              : "bg-gray-200 text-gray-400 cursor-not-allowed"
          }`}
        >
          {submitting ? (
            <>
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              {progress !== null && progress < 100 ? `Uploading photo ${progress}%` : "Submitting..."}
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              Send to editorial review
            </>
          )}
        </button>
        <p className="flex items-center justify-center gap-1 text-center text-[11px] leading-relaxed text-muted"><MapPin className="h-3 w-3" /> Add the location in your description.</p>
      </div>
    </div>
  );
}

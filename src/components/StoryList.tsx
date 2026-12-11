"use client";


import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { useApp } from "@/components/AppShell";
import StoryCard from "@/components/StoryCard";

function clock(ms: number) {
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** The reporter's own stories, newest first, with loading, empty and error states. */
export default function StoryList({ limit }: { limit?: number }) {
  const { stories, storiesState, refresh, profile } = useApp();
  const shown = limit ? stories.slice(0, limit) : stories;

  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs text-muted" aria-live="polite">
        <span>
          {storiesState.error
            ? `${storiesState.error}${storiesState.updatedAt ? ` Showing the list from ${clock(storiesState.updatedAt)}.` : ""}`
            : storiesState.updatedAt
              ? `Updated ${clock(storiesState.updatedAt)}`
              : ""}
        </span>
        <button type="button" onClick={() => void refresh()} className="flex min-h-11 shrink-0 items-center gap-1.5 px-2 font-semibold text-brand press-effect">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
        </button>
      </div>

      {storiesState.loading && stories.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted" role="status">Loading your stories…</p>
      ) : stories.length === 0 && !storiesState.error ? (
        <div className="mt-2 rounded-2xl border border-dashed border-border bg-card px-5 py-10 text-center">
          <p className="font-bold">No stories yet</p>
          <p className="mt-1 text-sm text-muted">Send your first story and its slug will show here.</p>
          <Link href="/upload" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-sm font-bold text-white press-effect">Send a story</Link>
        </div>
      ) : (
        <div className="divide-y divide-border md:grid md:grid-cols-2 md:gap-x-12 md:divide-y-0">
          {shown.map((s) => <StoryCard key={s.id} story={s} fallbackFolder={profile.ftp_folder} />)}
        </div>
      )}
    </div>
  );
}

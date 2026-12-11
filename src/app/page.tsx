"use client";


import Link from "next/link";
import { PenLine } from "lucide-react";
import { useApp } from "@/components/AppShell";
import StoryList from "@/components/StoryList";


export default function MyStoriesPage() {
  const { profile, live } = useApp();
  return (
    <div className="px-4 pb-12 pt-8 md:px-12 md:pt-12">
      <header>
        <p className="text-sm font-semibold text-signal">{profile.name_hi || profile.name}</p>
        <h1 className="mt-0.5 text-[28px] font-black leading-tight tracking-[-0.03em] text-brand">My stories</h1>
        <p className="mt-1 text-sm text-muted">Send the text here. Your video goes to FTP with the slug the office gives each story.</p>
      </header>

      <Link href="/upload" className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-[15px] font-bold text-white press-effect md:inline-flex md:w-auto md:px-6">
        <PenLine className="h-4 w-4" aria-hidden="true" /> Send a story
      </Link>

      <section className="mt-6" aria-labelledby="list-heading">
        <h2 id="list-heading" className="sr-only">Your stories, newest first</h2>
        <StoryList />
      </section>

      {!live && <p className="mt-6 text-center text-xs text-muted">Demo mode: stories stay in this browser and nothing reaches the office.</p>}
    </div>
  );
}

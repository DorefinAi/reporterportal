"use client";

import Link from "next/link";
import { BadgeCheck, ChevronRight, FileCheck2, LogOut, MessageSquareText, Send, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppShell";

export default function ProfilePage() {
  const { logout, reports, profile, live } = useApp();
  const name = profile?.name ?? "Reporter";
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const underReview = reports.filter((report) => report.status === "reviewing" || (report.status ?? "submitted") === "submitted").length;
  const published = reports.filter((report) => report.status === "published").length;

  return <div className="min-h-dvh bg-background px-5 pb-8 pt-6">
    <header className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-signal">Reporter profile</p><h1 className="mt-1 text-3xl font-black tracking-[-0.035em] text-brand">Your contribution</h1></div><div className="flex h-11 w-11 items-center justify-center rounded-full bg-brand text-sm font-black text-white">{initials}</div></header>

    <section className="mt-7 border-y border-border py-5"><div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"><BadgeCheck className="h-6 w-6" /></div><div><h2 className="font-bold">{name}</h2><p className="mt-0.5 text-xs text-muted">{live ? "Reporter" : "Verified community reporter"} · {profile?.place}</p></div></div><p className="mt-4 text-sm leading-relaxed text-muted">Your reports help the desk identify local stories worth verifying and publishing.</p></section>

    <section className="pt-7" aria-labelledby="activity-title"><h2 id="activity-title" className="text-lg font-bold">Your desk</h2><div className="mt-3 grid grid-cols-3 divide-x divide-border rounded-2xl border border-border bg-card">{[[reports.length, "Filed"], [underReview, "In review"], [published, "Published"]].map(([value, label]) => <div key={String(label)} className="px-2 py-4 text-center"><p className="text-2xl font-black text-brand">{value}</p><p className="mt-1 text-[11px] font-semibold text-muted">{label}</p></div>)}</div></section>

    <section className="pt-8" aria-labelledby="review-title"><h2 id="review-title" className="text-lg font-bold">How editorial review works</h2><div className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card"><div className="flex gap-3 p-4"><Send className="mt-0.5 h-5 w-5 shrink-0 text-signal" /><div><h3 className="text-sm font-bold">You submit a lead</h3><p className="mt-1 text-xs leading-relaxed text-muted">Include clear facts, a location, and any context an editor needs.</p></div></div><div className="flex gap-3 p-4"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand" /><div><h3 className="text-sm font-bold">Editors verify the details</h3><p className="mt-1 text-xs leading-relaxed text-muted">They may check sources, request more context, or decide the story is not ready.</p></div></div><div className="flex gap-3 p-4"><FileCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" /><div><h3 className="text-sm font-bold">Approved stories are published</h3><p className="mt-1 text-xs leading-relaxed text-muted">A published status means the newsroom has taken the story forward.</p></div></div></div></section>

    <section className="pt-8"><div className="rounded-2xl bg-brand px-5 py-5 text-white"><MessageSquareText className="h-5 w-5 text-white/75" /><h2 className="mt-3 text-lg font-bold">A good report is specific.</h2><p className="mt-1 text-sm leading-relaxed text-white/75">Name what you saw, not what you heard. Add time, place, and the people or services involved.</p><Link href="/upload" className="mt-4 flex min-h-11 items-center justify-center gap-1 rounded-xl bg-white px-4 py-3 text-sm font-bold text-brand">File a report <ChevronRight className="h-4 w-4" /></Link></div></section>

    <button onClick={logout} className="mt-7 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm font-bold text-foreground transition-colors hover:bg-brand-light"><LogOut className="h-4 w-4" /> Sign out</button>
    {!live && <p className="mt-5 text-center text-[11px] text-muted">Sutrajan static prototype · your activity is stored in this browser</p>}
  </div>;
}

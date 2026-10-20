"use client";

import Link from "next/link";
import { ArrowUpRight, Camera, CheckCircle2, ChevronRight, Clock3, FileText, Send } from "lucide-react";
import { Report, useApp } from "@/components/AppShell";

const statusStyle = { draft: "bg-brand-light text-brand", submitted: "bg-amber-50 text-amber-800", reviewing: "bg-sky-50 text-sky-800", published: "bg-emerald-50 text-emerald-800", rejected: "bg-red-50 text-red-800" };
const statusCopy = { draft: "Draft", submitted: "Submitted", reviewing: "In editorial review", published: "Published", rejected: "Not taken forward" };

function timeAgo(timestamp: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(timestamp).getTime()) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} hr ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}

function ReportRow({ report }: { report: Report }) {
  const status = report.status ?? "submitted";
  return <article className="border-b border-border py-4 last:border-0">
    <div className="flex gap-3">
      {report.image ? <img src={report.image} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" /> : <div className="h-20 w-20 shrink-0 rounded-xl bg-brand-light flex items-center justify-center"><FileText className="h-5 w-5 text-brand" aria-hidden="true" /></div>}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${statusStyle[status]}`}>{statusCopy[status]}</span><span className="shrink-0 text-[11px] text-muted">{timeAgo(report.timestamp)}</span></div>
        <h2 className="mt-2 text-[15px] font-bold leading-snug text-foreground">{report.headline}</h2>
        <p className="mt-1 line-clamp-1 text-xs leading-relaxed text-muted">{report.description}</p>
      </div>
    </div>
  </article>;
}

export default function HomePage() {
  const { reports, live } = useApp();
  const submitted = reports.filter((report) => (report.status ?? "submitted") === "submitted").length;
  const reviewing = reports.filter((report) => report.status === "reviewing").length;
  const published = reports.filter((report) => report.status === "published").length;
  return <div className="min-h-dvh bg-background pb-7">
    <header className="px-5 pb-5 pt-6"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-signal">Sutrajan</p><h1 className="mt-1 text-3xl font-black tracking-[-0.035em] text-brand">Your reporting desk</h1><p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">File verified leads and follow every story through editorial review.</p></div><div className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-white" aria-label="Verified reporter"><CheckCircle2 className="h-5 w-5" /></div></div></header>
    <section className="mx-4 overflow-hidden rounded-2xl bg-brand px-5 py-5 text-white shadow-[0_14px_28px_rgba(25,43,69,0.18)]"><div className="flex items-start justify-between gap-4"><div><h2 className="text-xl font-bold tracking-[-0.02em]">See something worth reporting?</h2><p className="mt-1 max-w-xs text-sm leading-relaxed text-white/75">A clear account, location and photo help editors act quickly.</p></div><Camera className="mt-1 h-6 w-6 shrink-0 text-white/80" /></div><Link href="/upload" className="mt-5 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-brand transition-transform active:scale-[0.98]">File a report <ArrowUpRight className="h-4 w-4" /></Link></section>
    <section className="px-5 pt-7" aria-labelledby="status-heading"><div className="flex items-end justify-between"><div><h2 id="status-heading" className="text-lg font-bold text-foreground">Story status</h2><p className="mt-1 text-xs text-muted">Your work, at a glance</p></div><span className="text-xs font-semibold text-muted">{reports.length} total</span></div><div className="mt-4 grid grid-cols-3 divide-x divide-border rounded-2xl border border-border bg-card">{[[submitted, "Submitted", "text-amber-800"], [reviewing, "In review", "text-sky-800"], [published, "Published", "text-emerald-800"]].map(([value, label, tone]) => <div key={String(label)} className="px-2 py-4 text-center"><p className={`text-2xl font-black ${tone}`}>{value}</p><p className="mt-1 text-[11px] font-semibold text-muted">{label}</p></div>)}</div></section>
    <section className="px-5 pt-8" aria-labelledby="reports-heading"><div className="flex items-center justify-between"><h2 id="reports-heading" className="text-lg font-bold text-foreground">Recent reports</h2><Link href="/upload" className="flex items-center gap-1 text-xs font-bold text-signal">New report <ChevronRight className="h-3.5 w-3.5" /></Link></div>{reports.length === 0 ? <div className="mt-4 rounded-2xl border border-dashed border-border bg-card px-5 py-10 text-center"><Send className="mx-auto h-6 w-6 text-muted" /><p className="mt-3 font-bold">Your desk is clear</p><p className="mt-1 text-sm text-muted">Submit your first report when news breaks.</p></div> : <div className="mt-3">{reports.map((report) => <ReportRow key={report.id} report={report} />)}</div>}</section>
    {!live && <p className="flex items-center justify-center gap-1 px-5 pt-6 text-center text-[11px] text-muted"><Clock3 className="h-3 w-3" /> Editorial reviews are simulated in this static prototype.</p>}
  </div>;
}

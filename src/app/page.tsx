"use client";

import { Zap, Clock, Image as ImageIcon, MessageSquare, RefreshCw, FileText } from "lucide-react";
import { useApp, Report } from "@/components/AppShell";

function timeAgo(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function ReportCard({ report }: { report: Report }) {
  return (
    <article className="bg-white border border-border rounded-2xl overflow-hidden">
      {report.image && (
        <div className="relative">
          <img src={report.image} alt={report.headline} className="w-full h-44 object-cover" />
          <div className="absolute top-2 left-2 flex gap-1.5">
            {report.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="text-[9px] font-bold bg-black/60 text-white px-2 py-0.5 rounded-full uppercase tracking-wide">
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="p-3.5">
        {!report.image && report.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {report.tags.map((tag) => (
              <span key={tag} className="text-[9px] font-bold bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full uppercase tracking-wide">
                {tag}
              </span>
            ))}
          </div>
        )}

        <h2 className="text-[15px] font-bold leading-snug mb-1.5">{report.headline}</h2>
        <p className="text-xs text-muted leading-relaxed line-clamp-3">{report.description}</p>

        {report.comments && (
          <div className="mt-2.5 bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-2 flex items-start gap-1.5">
            <MessageSquare className="w-3 h-3 text-gray-500 mt-0.5 shrink-0" />
            <p className="text-[11px] text-gray-600 italic">{report.comments}</p>
          </div>
        )}

        <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-border/60">
          <span className="text-[11px] text-muted flex items-center gap-1">
            <Clock className="w-3 h-3" /> {timeAgo(report.timestamp)}
          </span>
          {report.image && (
            <span className="text-[11px] text-muted flex items-center gap-1">
              <ImageIcon className="w-3 h-3" /> Photo
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export default function HomePage() {
  const { reports } = useApp();
  const total = reports.length;

  return (
    <div className="hide-scrollbar">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-lg border-b border-border px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-black flex items-center justify-center">
              <Zap className="w-4 h-4 text-white" fill="white" />
            </div>
            <div>
              <h1 className="text-base font-extrabold leading-tight">NewsReport</h1>
              <p className="text-[10px] text-muted">Reporter Portal</p>
            </div>
          </div>
          <button className="p-2 bg-card border border-border rounded-xl press-effect">
            <RefreshCw className="w-4 h-4 text-muted" />
          </button>
        </div>
      </header>

      {/* Stats Bar */}
      <div className="px-4 py-3 border-b border-border/50">
        <div className="flex items-center justify-around">
          <div className="text-center">
            <p className="text-lg font-extrabold">{total}</p>
            <p className="text-[10px] text-muted font-medium">Submitted</p>
          </div>
          <div className="w-px h-8 bg-border" />
          <div className="text-center">
            <p className="text-lg font-extrabold text-green-600">{total}</p>
            <p className="text-[10px] text-muted font-medium">In Queue</p>
          </div>
          <div className="w-px h-8 bg-border" />
          <div className="text-center">
            <p className="text-lg font-extrabold text-gray-400">0</p>
            <p className="text-[10px] text-muted font-medium">Published</p>
          </div>
        </div>
      </div>

      {/* Reports List */}
      <div className="px-4 py-4 space-y-3">
        <h2 className="text-xs font-bold text-muted uppercase tracking-wider">
          Your Reports
        </h2>

        {total === 0 ? (
          <div className="flex flex-col items-center py-16 text-center">
            <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
              <FileText className="w-7 h-7 text-gray-400" />
            </div>
            <p className="text-sm font-semibold text-gray-600">No reports yet</p>
            <p className="text-xs text-gray-400 mt-1">Tap Submit to file your first report</p>
          </div>
        ) : (
          reports.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))
        )}
      </div>

      <div className="h-8" />
    </div>
  );
}

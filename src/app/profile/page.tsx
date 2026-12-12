"use client";


import { useState } from "react";
import { FolderUp, LogOut, PenLine } from "lucide-react";
import { useApp } from "@/components/AppShell";

export default function ProfilePage() {
  const { profile, logout, live } = useApp();
  const [leaving, setLeaving] = useState(false);
  const initials = profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  // The shared login has no district or FTP folder of its own; each story carries its own district.
  const hasOwnPlace = Boolean(profile.district || profile.ftp_folder);

  return (
    <div className="px-4 pb-12 pt-8 md:mx-auto md:max-w-2xl md:px-12 md:pt-12">
      <header className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-black text-white" aria-hidden="true">{initials}</div>
        <div className="min-w-0">
          <h1 className="truncate text-[24px] font-black leading-tight tracking-[-0.03em] text-brand">{profile.name}</h1>
          {profile.name_hi && <p className="text-[15px] text-foreground">{profile.name_hi}</p>}
        </div>
      </header>

      <dl className="mt-6 divide-y divide-border rounded-2xl border border-border bg-card text-sm">
        <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-muted">Username</dt><dd className="font-mono font-semibold">{profile.username}</dd></div>
        {hasOwnPlace ? (
          <>
            {profile.district && <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-muted">District</dt><dd className="font-semibold">{profile.district}</dd></div>}
            {profile.ftp_folder && <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-muted">FTP folder</dt><dd className="font-mono font-semibold">{profile.ftp_folder}</dd></div>}
          </>
        ) : (
          <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-muted">Login</dt><dd className="font-semibold">Shared login for all reporters</dd></div>
        )}
      </dl>

      <p className="mt-4 text-sm text-muted">Everyone uses this one login. Type your own reporter code on each story.</p>

      <section className="mt-8" aria-labelledby="how-title">
        <h2 id="how-title" className="text-lg font-bold">How a story reaches the desk</h2>
        <ol className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card">
          <li className="flex gap-3 p-4"><PenLine className="mt-0.5 h-5 w-5 shrink-0 text-signal" aria-hidden="true" /><p className="text-sm leading-relaxed"><b>Send the text here.</b> Pick the district and story type, type your reporter code and the slug subject, then send. If your subject is in Hindi, the office makes the English slug.</p></li>
          <li className="flex gap-3 p-4"><FolderUp className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" /><p className="text-sm leading-relaxed"><b>Upload your video</b> to FTP with the slug shown after you send (for a Hindi subject, the slug the office gives you), in today&apos;s date folder as usual.</p></li>
        </ol>
      </section>

      <button type="button" disabled={leaving} onClick={async () => { setLeaving(true); await logout(); }}
        className="mt-8 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground press-effect hover:bg-brand-light">
        <LogOut className="h-4 w-4" aria-hidden="true" /> {leaving ? "Signing out…" : "Sign out"}
      </button>
      {!live && <p className="mt-5 text-center text-xs text-muted">Demo mode: nothing here reaches the office.</p>}
    </div>
  );
}

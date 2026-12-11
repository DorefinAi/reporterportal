"use client";


import { useState } from "react";
import { FolderUp, LogOut, PenLine } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { PASSWORD_MIN } from "@/lib/portal";


const field = "w-full rounded-xl border border-border bg-card px-3 py-3 text-[16px] outline-none transition-colors focus:border-brand";

function PasswordForm() {
  const { changePassword } = useApp();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (password.length < PASSWORD_MIN) return setResult({ ok: false, text: `Use at least ${PASSWORD_MIN} characters.` });
    if (password !== confirm) return setResult({ ok: false, text: "The two passwords are not the same." });
    setSaving(true);
    setResult(null);
    try {
      await changePassword(password);
      setPassword("");
      setConfirm("");
      setResult({ ok: true, text: "Password changed. Use the new one next time you sign in." });
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : "Could not change the password." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <div>
        <label htmlFor="new-password" className="mb-1.5 block text-sm font-bold">New password</label>
        <input id="new-password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} value={password}
          onChange={(e) => setPassword(e.target.value)} className={field} aria-describedby="pw-help" />
        <p id="pw-help" className="mt-1 text-xs text-muted">At least {PASSWORD_MIN} characters.</p>
      </div>
      <div>
        <label htmlFor="confirm-password" className="mb-1.5 block text-sm font-bold">Type it again</label>
        <input id="confirm-password" type="password" autoComplete="new-password" value={confirm}
          onChange={(e) => setConfirm(e.target.value)} className={field} />
      </div>
      {result && (
        <p role={result.ok ? "status" : "alert"} className={`rounded-xl border px-3 py-2.5 text-sm ${result.ok ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-900"}`}>
          {result.text}
        </p>
      )}
      <button type="submit" disabled={saving || !password || !confirm}
        className="min-h-12 w-full rounded-xl bg-brand px-4 text-sm font-bold text-white press-effect disabled:cursor-not-allowed disabled:bg-border disabled:text-muted">
        {saving ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}

export default function ProfilePage() {
  const { profile, logout, live } = useApp();
  const [leaving, setLeaving] = useState(false);
  const initials = profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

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
        <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-muted">District</dt><dd className="font-semibold">{profile.district || "—"}</dd></div>
        <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-muted">FTP folder</dt><dd className="font-mono font-semibold">{profile.ftp_folder || "—"}</dd></div>
      </dl>

      <section className="mt-8" aria-labelledby="how-title">
        <h2 id="how-title" className="text-lg font-bold">How a story reaches the desk</h2>
        <ol className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card">
          <li className="flex gap-3 p-4"><PenLine className="mt-0.5 h-5 w-5 shrink-0 text-signal" aria-hidden="true" /><p className="text-sm leading-relaxed"><b>Send the text here.</b> Headline, story, and a note for the desk if needed.</p></li>
          <li className="flex gap-3 p-4"><FolderUp className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" /><p className="text-sm leading-relaxed"><b>Wait for the slug</b> in My stories (about a minute), then upload your video to FTP with that slug, in today&apos;s date folder as usual.</p></li>
        </ol>
      </section>

      <section className="mt-8" aria-labelledby="pw-title">
        <h2 id="pw-title" className="mb-3 text-lg font-bold">Change password</h2>
        <PasswordForm />
      </section>

      <button type="button" disabled={leaving} onClick={async () => { setLeaving(true); await logout(); }}
        className="mt-8 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground press-effect hover:bg-brand-light">
        <LogOut className="h-4 w-4" aria-hidden="true" /> {leaving ? "Signing out…" : "Sign out"}
      </button>
      {!live && <p className="mt-5 text-center text-xs text-muted">Demo mode: nothing here reaches the office.</p>}
    </div>
  );
}

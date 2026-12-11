"use client";


import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

interface LoginPageProps {
  /** Throws with the message to show */
  onLogin: (username: string, password: string) => Promise<void>;
  /** Signing in to Supabase; false on the demo data */
  live: boolean;
  /** A message to show on arrival, e.g. a login the office has not set up */
  notice?: string | undefined;
}

const field =
  "w-full rounded-xl border border-border bg-card px-3.5 py-3 text-[16px] font-medium outline-none transition-colors focus:border-brand placeholder:text-muted";

export default function LoginPage({ onLogin, live, notice }: LoginPageProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(notice ?? "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError("");
    if (!username.trim() || !password) {
      setError("Type your username and password.");
      return;
    }
    setLoading(true);
    try {
      await onLogin(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background md:flex-row">
      <aside className="hidden md:flex md:w-[42%] md:shrink-0 md:flex-col md:bg-brand md:px-12 md:py-14 md:text-white">
        <span className="inline-block w-fit rounded-xl bg-white p-3"><img src="/brand/logo.png" alt="1st India News" className="h-14 w-auto" /></span>
        <h1 className="mt-8 text-[44px] font-black leading-none tracking-[-0.035em]">First Reporter</h1>
        <p className="mt-4 max-w-sm text-[15px] text-white/85">Reporter portal. Send your story text; the office gives you the slug for FTP.</p>
      </aside>
      <main className="flex flex-1 flex-col justify-center px-4 py-10 md:px-10">
        <div className="mx-auto w-full max-w-sm">
          <div className="md:hidden">
            <img src="/brand/logo.png" alt="1st India News" className="h-12 w-auto" />
            <h1 className="mt-1 text-[32px] font-black leading-none tracking-[-0.035em] text-brand">First Reporter</h1>
            <p className="mt-2 text-sm text-muted">Reporter portal. Send your story text; the office gives you the slug for FTP.</p>
          </div>

          <form onSubmit={submit} className="mt-8 space-y-4 md:mt-0" noValidate>
            {error && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-900">{error}</p>
            )}
            <div>
              <label htmlFor="username" className="mb-1.5 block text-sm font-bold">Username or email</label>
              <input id="username" type="text" value={username} onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. KAMALKANT or you@example.com" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                className={`${field} placeholder:normal-case`} />
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-bold">Password</label>
              <div className="relative">
                <input id="password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password" className={`${field} pr-12`} />
                <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}
                  className="absolute right-0 top-0 flex h-full w-12 items-center justify-center text-muted">
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
            </div>
            <button type="submit" disabled={loading}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 text-[15px] font-bold text-white press-effect disabled:cursor-not-allowed disabled:bg-border disabled:text-muted">
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="mt-6 text-sm text-muted">
            {live ? "No login yet, or forgot your password? Call the desk." : "Demo mode: any username and a password of 3 or more characters."}
          </p>
        </div>
      </main>
    </div>
  );
}

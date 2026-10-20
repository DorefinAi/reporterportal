"use client";

import { useState } from "react";
import { Zap, Eye, EyeOff, ArrowRight } from "lucide-react";

interface LoginPageProps {
  /** Throws with the message to show */
  onLogin: (username: string, password: string) => Promise<void>;
  /** Signing in to the real newsroom backend: username login, no guest access */
  live: boolean;
}

export default function LoginPage({ onLogin, live }: LoginPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    setError("");
    if (!email.trim() || !password.trim()) {
      setError("Please fill in all fields");
      return;
    }
    setLoading(true);
    try {
      await onLogin(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleLogin();
  };

  return (
    <div className="min-h-dvh bg-white flex flex-col">
      <div className="flex-1 flex flex-col items-center justify-center px-6">
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center">
          <div className="w-14 h-14 rounded-2xl bg-black flex items-center justify-center shadow-lg mb-4">
            <Zap className="w-7 h-7 text-white" fill="white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Sutrajan</h1>
          <p className="text-sm text-gray-400 mt-1">Reporter app · 1st India News</p>
        </div>

        {/* Form */}
        <div className="w-full max-w-sm space-y-4">
          {error && (
            <div className="bg-gray-100 border border-gray-300 text-gray-800 text-xs font-medium px-3 py-2.5 rounded-xl">
              {error}
            </div>
          )}

          <div>
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">
              {live ? "Username" : "Email or Phone"}
            </label>
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={live ? "Your newsroom username" : "reporter@example.com"}
              autoComplete="username"
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-3 text-sm font-medium outline-none focus:border-black focus:ring-2 focus:ring-black/5 transition-all placeholder:text-gray-400"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Enter your password"
                autoComplete="current-password"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-3 pr-11 text-sm font-medium outline-none focus:border-black focus:ring-2 focus:ring-black/5 transition-all placeholder:text-gray-400"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 press-effect"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {!live && (
          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" defaultChecked className="w-4 h-4 rounded border-gray-300 text-black focus:ring-black" />
              <span className="text-xs text-gray-500 font-medium">Remember me</span>
            </label>
            <button className="text-xs font-semibold text-black press-effect">
              Forgot password?
            </button>
          </div>
          )}

          {/* Login Button */}
          <button
            onClick={handleLogin}
            disabled={loading}
            className={`w-full py-3.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all press-effect mt-2 ${
              loading
                ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                : "bg-black text-white shadow-lg hover:bg-gray-800 active:bg-gray-900"
            }`}
          >
            {loading ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                Sign In
                <ArrowRight size={16} />
              </>
            )}
          </button>

          {!live && (
          <>
          {/* Divider */}
          <div className="flex items-center gap-3 py-2">
            <div className="flex-1 h-px bg-gray-200" />
            <span className="text-[11px] text-gray-400 font-medium">or</span>
            <div className="flex-1 h-px bg-gray-200" />
          </div>

          {/* Quick Login */}
          <button
            onClick={handleLogin}
            className="w-full py-3 rounded-xl text-sm font-semibold text-gray-700 bg-gray-100 border border-gray-200 press-effect hover:bg-gray-200 transition-colors"
          >
            Continue as Guest
          </button>
          </>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="pb-8 text-center">
        {live ? (
          <p className="text-[11px] text-gray-400">No login yet? Ask the assignment desk to set you up.</p>
        ) : (
          <p className="text-[11px] text-gray-400">
            Don&apos;t have an account?{" "}
            <button className="font-semibold text-black press-effect">Sign up</button>
          </p>
        )}
        <p className="text-[10px] text-gray-300 mt-3">Sutrajan v1.0.0</p>
      </div>
    </div>
  );
}

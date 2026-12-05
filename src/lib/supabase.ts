"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// The portal talks only to Supabase (samvadia/backend/portal_cloud/README.md is the contract).
// Both settings are public build-time values; the row-level security in schema.sql is what protects the data.
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const SUPABASE_ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();

/**
 * live: both settings present. demo: settings missing in development only.
 * unconfigured: a production build without settings, which must never pretend to send stories.
 */
export const portalMode: "live" | "demo" | "unconfigured" =
  SUPABASE_URL !== "" && SUPABASE_ANON_KEY !== "" ? "live" : process.env.NODE_ENV === "production" ? "unconfigured" : "demo";

export const supabaseEnabled = portalMode === "live";

/** How long any one request may take before the portal gives up and says so. */
export const REQUEST_TIMEOUT_MS = 15_000;

/** An AbortSignal that fires after ms (AbortSignal.timeout is missing on older phones). */
export function timeoutSignal(ms = REQUEST_TIMEOUT_MS): AbortSignal {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), ms);
  return ctrl.signal;
}

let client: SupabaseClient | null = null;

/** The one Supabase client for this tab. Only call it when supabaseEnabled is true. */
export function supabase(): SupabaseClient {
  if (!supabaseEnabled) throw new Error("Supabase is not configured");
  if (!client) {
    // Default auth storage (localStorage) keeps the reporter signed in across reloads.
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  }
  return client;
}

/** Last resort after a failed sign-out: drop the saved session so a reload cannot sign back in. */
export function forgetSavedSession(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith("sb-") && k.endsWith("-auth-token")) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // storage blocked: nothing was saved there either
  }
}

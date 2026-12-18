"use client";


import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import BottomNav from "@/components/BottomNav";
import SideNav from "@/components/SideNav";
import LoginPage from "@/components/LoginPage";
import { UploadQueueProvider, UploadStrip } from "@/components/send/UploadQueue";
import { DEMO_DISTRICTS } from "@/lib/locations";
import { forgetSavedSession, isDemoLogin, portalMode, supabase, supabaseEnabled, timeoutSignal } from "@/lib/supabase";
import {
  type District,
  type Draft,
  type ReporterProfile,
  NOT_SET_UP,
  loginEmail,
  normaliseUsername,
  readStore,
  removeStore,
  slugPreview,
  splitStory,
  writeStore,
} from "@/lib/portal";

interface DistrictsState {
  loading: boolean;
  /** Set when the last load failed; the list keeps what it had */
  error: string | null;
}

interface AppContextType {
  userId: string;
  profile: ReporterProfile;
  /** True when stories go to Supabase, false on the demo data (development only) */
  live: boolean;
  /** Live: portal_locations. Demo: DEMO_DISTRICTS. */
  districts: District[];
  districtsState: DistrictsState;
  reloadDistricts: () => Promise<void>;
  /**
   * Resolves once the story is stored (or was already stored); throws with a message to show.
   * slug: the slug the database made (null for a Hindi subject: the office makes it).
   */
  /** id: the stored story, for attaching files (null in demo mode). */
  sendStory: (d: Draft) => Promise<{ slug: string | null; id: string | null }>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextType | null>(null);

export function useApp(): AppContextType {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp outside AppShell");
  return ctx;
}

const NO_CONNECTION = "No connection. Check your network.";
const EMPTY_DISTRICTS: DistrictsState = { loading: true, error: null };

// ---------- error wording ----------

type ErrLike = { message?: string | undefined; name?: string | undefined; code?: string | undefined; status?: number | undefined } | null | undefined;

function isNetworkError(err: ErrLike): boolean {
  if (!err) return false;
  const msg = (err.message ?? "").toLowerCase();
  return (
    err.name === "AuthRetryableFetchError" ||
    err.name === "AbortError" ||
    err.name === "TimeoutError" ||
    msg.includes("abort") ||
    msg.includes("timed out") ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("load failed") ||
    (typeof navigator !== "undefined" && navigator.onLine === false)
  );
}

// ---------- live (Supabase) ----------

const profileKey = (userId: string) => `portal_profile_v1:${userId}`;

type ProfileResult = { kind: "ok"; profile: ReporterProfile } | { kind: "not_set_up" } | { kind: "offline" };

/**
 * The reporter's row. Only a missing row, an inactive row or a definite permission error mean "not set up";
 * anything passing (network, timeout, 5xx, 429, a token being renewed) is "offline" and keeps the session,
 * using the copy this phone saved last time when there is one.
 */
async function fetchProfile(userId: string): Promise<ProfileResult> {
  let result;
  try {
    result = await supabase()
      .from("portal_reporters")
      .select("username,name,name_hi,district,ftp_folder,active")
      .eq("user_id", userId)
      .abortSignal(timeoutSignal())
      .maybeSingle<ReporterProfile>();
  } catch {
    result = null;
  }
  const offline = (): ProfileResult => {
    const cached = readStore<ReporterProfile>(profileKey(userId));
    return cached && cached.active ? { kind: "ok", profile: cached } : { kind: "offline" };
  };
  if (!result) return offline();
  const { data, error, status } = result;
  if (error) {
    const denied = error.code === "42501" || status === 403;
    return denied ? { kind: "not_set_up" } : offline();
  }
  if (!data || !data.active) {
    removeStore(profileKey(userId));
    return { kind: "not_set_up" };
  }
  writeStore(profileKey(userId), data);
  return { kind: "ok", profile: data };
}

/** Always ends signed out on this phone, whatever the server or the network does. */
async function signOutHere(): Promise<void> {
  const sb = supabase();
  try {
    const { error } = await sb.auth.signOut();
    if (!error) return;
  } catch {
    // fall through to the local sign-out
  }
  try {
    const { error } = await sb.auth.signOut({ scope: "local" });
    if (!error) return;
  } catch {
    // fall through
  }
  forgetSavedSession();
}

/** Ends any real Supabase session on this phone without a server call (scope local), so a dummy login cannot leave one behind. */
async function dropRealSession(): Promise<void> {
  if (!supabaseEnabled) return;
  try {
    await supabase().auth.signOut({ scope: "local" });
  } catch {
    // fall through: the saved session is removed below
  }
  forgetSavedSession();
}

// ---------- demo ----------

const DEMO_AUTH = "portal_demo_auth_v1";
const DEMO_USER = "demo";
const DEMO_PROFILE: ReporterProfile = {
  username: "KAMALKANT",
  name: "Kamal Kant",
  name_hi: "कमल कांत",
  district: "Jaipur",
  ftp_folder: "JAIPUR",
  active: true,
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- the shell ----------

type Phase =
  | { name: "checking" }
  | { name: "signed_out"; notice?: string }
  | { name: "offline" }
  | { name: "ready"; userId: string; profile: ReporterProfile };

/** A production build without its Supabase settings: refuse to run rather than fake sending. */
function NotConfigured() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-4 text-center">
      <h1 className="text-xl font-black text-brand">This portal is not configured. Call the desk.</h1>
      <p className="max-w-xs text-sm text-muted">Stories cannot be sent from this page. Nothing you type here would reach the office.</p>
    </main>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  if (portalMode === "unconfigured") return <NotConfigured />;
  return <Shell>{children}</Shell>;
}

function Shell({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<Phase>({ name: "checking" });
  const [districts, setDistricts] = useState<District[]>([]);
  const [districtsState, setDistrictsState] = useState<DistrictsState>(EMPTY_DISTRICTS);
  /** The dummy login from the env vars: a local-only session, even when Supabase is configured. */
  const [demo, setDemo] = useState(false);
  /** True when nothing may reach Supabase: no settings (development) or the dummy login. */
  const local = !supabaseEnabled || demo;
  /** The user the screen belongs to; results for anyone else are dropped. */
  const currentUser = useRef<string | null>(null);
  /** Bumped on every sign-in attempt, so only the latest one may change the screen. */
  const authGen = useRef(0);
  /** Set while login() runs, so its own SIGNED_IN event is not handled twice. */
  const loggingIn = useRef(false);
  /** Set while a district load is running, so two loads never run at once. */
  const loadingDistricts = useRef<symbol | null>(null);

  /** Every change of who is on screen goes through here: it resets the district list. */
  const enter = useCallback((next: Phase) => {
    const nextUser = next.name === "ready" ? next.userId : null;
    if (nextUser !== currentUser.current) {
      currentUser.current = nextUser;
      loadingDistricts.current = null;
      setDistricts([]);
      setDistrictsState(EMPTY_DISTRICTS);
    }
    setPhase(next);
  }, []);

  const signedInAs = useCallback(
    async (userId: string) => {
      const gen = ++authGen.current;
      const result = await fetchProfile(userId);
      if (gen !== authGen.current) return;
      if (result.kind === "ok") enter({ name: "ready", userId, profile: result.profile });
      else if (result.kind === "offline") enter({ name: "offline" });
      else {
        await signOutHere();
        if (gen === authGen.current) enter({ name: "signed_out", notice: NOT_SET_UP });
      }
    },
    [enter]
  );

  /** Restore the session kept by Supabase (or the demo flag). Also the "Try again" of the offline screen. */
  const boot = useCallback(async () => {
    if (readStore<boolean>(DEMO_AUTH) === true) {
      setDemo(true);
      enter({ name: "ready", userId: DEMO_USER, profile: DEMO_PROFILE });
      return;
    }
    if (!supabaseEnabled) {
      enter({ name: "signed_out" });
      return;
    }
    try {
      const { data } = await supabase().auth.getSession();
      const user = data.session?.user;
      if (user) await signedInAs(user.id);
      else enter({ name: "signed_out" });
    } catch {
      enter({ name: "offline" });
    }
  }, [enter, signedInAs]);

  useEffect(() => {
    const t = window.setTimeout(() => void boot(), 0);
    if (!supabaseEnabled) return () => window.clearTimeout(t);
    // Another tab signed out or in as someone else, or the session could not be renewed.
    // No awaits in here (supabase-js rule): the work is scheduled outside the callback.
    const { data: sub } = supabase().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        // Our own local sign-out when the dummy login starts: the demo session stays.
        if (readStore<boolean>(DEMO_AUTH) === true) return;
        authGen.current++;
        window.setTimeout(() => enter({ name: "signed_out" }), 0);
      } else if (event === "SIGNED_IN" && session && !loggingIn.current && session.user.id !== currentUser.current) {
        const id = session.user.id;
        window.setTimeout(() => void signedInAs(id), 0);
      }
    });
    return () => {
      window.clearTimeout(t);
      sub.subscription.unsubscribe();
    };
  }, [boot, enter, signedInAs]);

  const userId = phase.name === "ready" ? phase.userId : null;

  /** Live: the office's district list. A failed load keeps the last list and says so. */
  const reloadDistricts = useCallback(async () => {
    if (!userId || loadingDistricts.current) return;
    const mine = () => currentUser.current === userId;
    const token = Symbol("districts");
    loadingDistricts.current = token;
    setDistrictsState((s) => ({ ...s, loading: true }));
    if (local) {
      loadingDistricts.current = null;
      if (!mine()) return;
      setDistricts(DEMO_DISTRICTS);
      setDistrictsState({ loading: false, error: null });
      return;
    }
    try {
      // RLS returns active districts only.
      const { data, error } = await supabase()
        .from("portal_locations")
        .select("code,name,name_hi,ftp_folder")
        .order("sort")
        .order("name")
        .abortSignal(timeoutSignal());
      if (!mine()) return;
      if (error) {
        setDistrictsState({ loading: false, error: isNetworkError(error) ? NO_CONNECTION : "Could not load the districts." });
        return;
      }
      setDistricts((data ?? []) as District[]);
      setDistrictsState({ loading: false, error: null });
    } catch {
      if (mine()) setDistrictsState({ loading: false, error: NO_CONNECTION });
    } finally {
      if (loadingDistricts.current === token) loadingDistricts.current = null;
    }
  }, [userId, local]);

  // Load the districts once the reporter is on screen.
  useEffect(() => {
    if (!userId) return;
    const first = window.setTimeout(() => void reloadDistricts(), 0);
    return () => window.clearTimeout(first);
  }, [userId, reloadDistricts]);

  const login = useCallback(
    async (rawUsername: string, password: string) => {
      if (isDemoLogin(rawUsername, password)) {
        authGen.current++;
        await wait(300);
        writeStore(DEMO_AUTH, true); // before the local sign-out, so its event is ignored
        await dropRealSession();
        setDemo(true);
        enter({ name: "ready", userId: DEMO_USER, profile: DEMO_PROFILE });
        return;
      }
      const username = normaliseUsername(rawUsername);
      // An email is taken as typed; a username becomes its login email.
      const email = rawUsername.includes("@") ? rawUsername.trim().toLowerCase() : username ? loginEmail(username) : null;
      if (!email) throw new Error("Usernames are letters, numbers and _ only, like KAMALKANT, or type your email.");
      if (!supabaseEnabled) {
        await wait(700);
        if (password.length < 3) throw new Error("Wrong username or password.");
        writeStore(DEMO_AUTH, true);
        enter({ name: "ready", userId: DEMO_USER, profile: DEMO_PROFILE });
        return;
      }
      // A real reporter signing in ends any dummy session on this phone.
      removeStore(DEMO_AUTH);
      setDemo(false);
      loggingIn.current = true;
      try {
        const gen = ++authGen.current;
        const { data, error } = await supabase().auth.signInWithPassword({ email, password });
        if (error || !data.user) {
          if (isNetworkError(error)) throw new Error(NO_CONNECTION);
          if (error?.status === 429) throw new Error("Too many tries. Wait a few minutes, then try again.");
          if (error && error.status !== undefined && error.status >= 500) throw new Error("The server is not answering. Try again in a minute.");
          throw new Error("Wrong username or password.");
        }
        const result = await fetchProfile(data.user.id);
        if (gen !== authGen.current) return;
        if (result.kind === "ok") enter({ name: "ready", userId: data.user.id, profile: result.profile });
        // Signed in but the profile could not be read just now: keep the session, offer "Try again".
        else if (result.kind === "offline") enter({ name: "offline" });
        else {
          await signOutHere();
          throw new Error(NOT_SET_UP);
        }
      } finally {
        loggingIn.current = false;
      }
    },
    [enter]
  );

  const logout = useCallback(async () => {
    authGen.current++;
    if (!local) await signOutHere();
    removeStore(DEMO_AUTH);
    setDemo(false);
    enter({ name: "signed_out" });
  }, [enter, local]);

  const sendStory = useCallback(
    async (d: Draft): Promise<{ slug: string | null; id: string | null }> => {
      // The headline is taken from the first line of the story; the office sees both parts.
      const { headline, body } = splitStory(d.body);
      const args = {
        p_client_id: d.client_id,
        p_headline: headline.trim(),
        p_body: body.trim(),
        p_slug_subject: d.slug_subject.trim() || null,
        p_story_type: d.story_type || null,
        p_reporter_code: d.reporter_code.trim() || null,
        p_location_code: d.location_code || null,
        p_location_place: d.location_place.trim() || null,
      };
      if (local) {
        // Demo: nothing is stored, the send just takes a moment.
        await wait(1000);
        return { slug: slugPreview(d).slug, id: null };
      }
      // One write path: the send_story database function (the login has no direct insert right). It sets the date and
      // the slug and, on a repeat of the same client_id, returns the stored ones instead of storing again.
      // A long timeout so slow networks can finish; a retry after it is safe (same client_id).
      let result;
      try {
        result = await supabase().rpc("send_story", args).abortSignal(timeoutSignal(45_000));
      } catch {
        throw new Error("No connection, or no answer from the server. Your story is kept on this phone; sending again will not store it twice.");
      }
      const { data, error } = result;
      if (error) {
        if (isNetworkError(error)) throw new Error("No connection, or no answer from the server. Your story is kept on this phone; sending again will not store it twice.");
        if (error.code === "42501") throw new Error(NOT_SET_UP);
        if (error.code === "23514") throw new Error("Check the district, story type, slug subject and reporter code.");
        throw new Error("The server did not take it. Your story is kept on this phone.");
      }
      const row = data as { portal_slug?: unknown; id?: unknown } | null;
      const slug = row?.portal_slug;
      return { slug: typeof slug === "string" && slug !== "" ? slug : null, id: typeof row?.id === "string" ? row.id : null };
    },
    [local]
  );

  if (phase.name === "checking") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background" role="status" aria-label="Loading">
        <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-border border-t-brand" />
      </div>
    );
  }

  if (phase.name === "signed_out") {
    return <LoginPage key={phase.notice ?? "plain"} onLogin={login} live={supabaseEnabled} notice={phase.notice} />;
  }

  if (phase.name === "offline") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <h1 className="text-xl font-bold text-brand">No connection</h1>
        <p className="max-w-xs text-sm text-muted">The portal could not reach the server to check your login. You are still signed in, and your unsent story is still on this phone.</p>
        <button onClick={() => void boot()} className="min-h-11 rounded-xl bg-brand px-6 text-sm font-bold text-white press-effect">
          Try again
        </button>
        <button onClick={() => void logout()} className="min-h-11 px-4 text-sm font-semibold text-muted underline">
          Sign out
        </button>
      </div>
    );
  }

  const value: AppContextType = {
    userId: phase.userId,
    profile: phase.profile,
    live: !local,
    districts,
    districtsState,
    reloadDistricts,
    sendStory,
    logout,
  };

  return (
    <AppContext.Provider value={value}>
      {/* Uploads outlive a page change; keyed by user so signing out stops them and the next login starts empty */}
      <UploadQueueProvider key={phase.userId}>
        <div className="relative mx-auto min-h-dvh max-w-lg md:flex md:max-w-none">
          <SideNav />
          {/* Keyed by user: another reporter signing in gets a fresh Send page with their own draft */}
          <main key={phase.userId} className="min-w-0 pb-28 md:flex-1 md:pb-12">
            <UploadStrip />
            <div className="md:mx-auto md:max-w-5xl">{children}</div>
          </main>
          <BottomNav />
        </div>
      </UploadQueueProvider>
    </AppContext.Provider>
  );
}

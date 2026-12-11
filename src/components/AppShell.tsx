"use client";


import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import BottomNav from "@/components/BottomNav";
import SideNav from "@/components/SideNav";
import LoginPage from "@/components/LoginPage";
import { forgetSavedSession, isDemoLogin, portalMode, supabase, supabaseEnabled, timeoutSignal } from "@/lib/supabase";
import {
  type Draft,
  type ReporterProfile,
  type Submission,
  LIMITS,
  NOT_SET_UP,
  SUBMISSION_COLUMNS,
  loginEmail,
  normaliseUsername,
  readStore,
  removeStore,
  writeStore,
} from "@/lib/portal";

interface StoriesState {
  loading: boolean;
  /** Set when the last refresh failed; the list keeps what it had */
  error: string | null;
  updatedAt: number | null;
}

interface AppContextType {
  /** True when stories go to Supabase, false on the demo data (development only) */
  live: boolean;
  userId: string;
  profile: ReporterProfile;
  stories: Submission[];
  storiesState: StoriesState;
  refresh: () => Promise<void>;
  /** Resolves once the story is stored (or was already stored); throws with a message to show */
  sendStory: (d: Draft) => Promise<void>;
  /** Throws with a message to show */
  changePassword: (password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextType | null>(null);

export function useApp(): AppContextType {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp outside AppShell");
  return ctx;
}

const REFRESH_MS = 20_000;
/** A refresh older than this is treated as dead, so one hung request can never stop the list updating. */
const STUCK_MS = 20_000;
const NO_CONNECTION = "No connection. Check your network.";
const EMPTY_STORIES: StoriesState = { loading: true, error: null, updatedAt: null };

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
const DEMO_STORIES = "portal_demo_stories_v1";
const DEMO_USER = "demo";
const DEMO_PROFILE: ReporterProfile = {
  username: "KAMALKANT",
  name: "Kamal Kant",
  name_hi: "कमल कांत",
  district: "Jaipur",
  ftp_folder: "JAIPUR",
  active: true,
};

function minutesAgo(m: number) {
  return new Date(Date.now() - m * 60_000).toISOString();
}

function demoSeed(): Submission[] {
  const base = { story_type: null, urgent: false, status_note: null, slug: null, ftp_folder: null, status_at: null };
  return [
    { ...base, id: "seed-1", client_id: "seed-1", headline: "जयपुर: एसएमएस अस्पताल में ऑक्सीजन प्लांट का उद्घाटन", story_type: "AVB", created_at: minutesAgo(2), status: "sent" },
    { ...base, id: "seed-2", client_id: "seed-2", headline: "Jaipur: tanker overturns on Ajmer road, traffic diverted", story_type: "AV", urgent: true, created_at: minutesAgo(35), status: "with_desk", slug: "JAIPUR_TANKER_OVERTURN_AV_KAMALKANT", ftp_folder: "JAIPUR" },
    { ...base, id: "seed-3", client_id: "seed-3", headline: "चौमूं: किसानों का धरना तीसरे दिन भी जारी", story_type: "PKG", created_at: minutesAgo(190), status: "sent_back", status_note: "किसान नेता की बाइट भेजें", slug: "CHOMU_KISAN_DHARNA_PKG_KAMALKANT", ftp_folder: "JAIPUR" },
    { ...base, id: "seed-4", client_id: "seed-4", headline: "Sanganer: new flyover opens for traffic", story_type: "WT", created_at: minutesAgo(1500), status: "approved", slug: "SANGANER_FLYOVER_WT_KAMALKANT", ftp_folder: "JAIPUR" },
    { ...base, id: "seed-5", client_id: "seed-5", headline: "Ward meeting on water supply", story_type: "BRIEF", created_at: minutesAgo(2900), status: "rejected", status_note: "routine event" },
  ];
}

/** The demo "office": a story sent more than 30 s ago gets its slug, as the real office would in about a minute. */
function demoOffice(list: Submission[]): Submission[] {
  return list.map((s) => {
    if (s.status !== "sent" || Date.now() - new Date(s.created_at).getTime() < 30_000 || s.id.startsWith("seed-")) return s;
    const words = (s.headline.match(/[A-Za-z0-9]+/g) ?? ["STORY"]).slice(0, 3).join("_").toUpperCase();
    return { ...s, status: "with_desk", slug: `JAIPUR_${words}_${s.story_type || "AV"}_${DEMO_PROFILE.username}`, ftp_folder: DEMO_PROFILE.ftp_folder, status_at: new Date().toISOString() };
  });
}

function demoLoad(): Submission[] {
  const stored = readStore<Submission[]>(DEMO_STORIES);
  return Array.isArray(stored) ? stored : demoSeed();
}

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
  const [stories, setStories] = useState<Submission[]>([]);
  const [storiesState, setStoriesState] = useState<StoriesState>(EMPTY_STORIES);
  /** The dummy login from the env vars: a local-only session, even when Supabase is configured. */
  const [demo, setDemo] = useState(false);
  /** True when nothing may reach Supabase: no settings (development) or the dummy login. */
  const local = !supabaseEnabled || demo;
  /** The user the screen belongs to; results for anyone else are dropped. */
  const currentUser = useRef<string | null>(null);
  /** The refresh in flight, if any (self-heals after STUCK_MS). */
  const inFlight = useRef<{ user: string; startedAt: number } | null>(null);
  /** Bumped on every sign-in attempt, so only the latest one may change the screen. */
  const authGen = useRef(0);
  /** Set while login() runs, so its own SIGNED_IN event is not handled twice. */
  const loggingIn = useRef(false);

  /** Every change of who is on screen goes through here: it resets the list and the refresh guard. */
  const enter = useCallback((next: Phase) => {
    const nextUser = next.name === "ready" ? next.userId : null;
    if (nextUser !== currentUser.current) {
      currentUser.current = nextUser;
      inFlight.current = null;
      setStories([]);
      setStoriesState(EMPTY_STORIES);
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

  const refresh = useCallback(async () => {
    if (!userId) return;
    const busy = inFlight.current;
    if (busy && busy.user === userId && Date.now() - busy.startedAt < STUCK_MS) return;
    const token = { user: userId, startedAt: Date.now() };
    inFlight.current = token;
    const mine = () => currentUser.current === userId;
    try {
      if (local) {
        const list = demoOffice(demoLoad());
        writeStore(DEMO_STORIES, list);
        if (!mine()) return;
        setStories(list);
        setStoriesState({ loading: false, error: null, updatedAt: Date.now() });
        return;
      }
      // Row-level security limits this to the reporter's own stories.
      const { data, error } = await supabase()
        .from("submissions")
        .select(SUBMISSION_COLUMNS)
        .order("created_at", { ascending: false })
        .limit(50)
        .abortSignal(timeoutSignal());
      if (!mine()) return;
      if (error) {
        setStoriesState((s) => ({ ...s, loading: false, error: isNetworkError(error) ? NO_CONNECTION : "Could not load your stories." }));
        return;
      }
      setStories((data ?? []) as Submission[]);
      setStoriesState({ loading: false, error: null, updatedAt: Date.now() });
    } catch {
      if (mine()) setStoriesState((s) => ({ ...s, loading: false, error: NO_CONNECTION }));
    } finally {
      if (inFlight.current === token) inFlight.current = null;
    }
  }, [userId, local]);

  // Keep the list fresh: every 20 s while the page is on screen, and whenever it comes back.
  useEffect(() => {
    if (!userId) return;
    const first = window.setTimeout(() => void refresh(), 0);
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, REFRESH_MS);
    const onShow = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onShow);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(tick);
      window.removeEventListener("focus", onShow);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [userId, refresh]);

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
    if (demo) removeStore(DEMO_STORIES); // the dummy stories go with the dummy login
    removeStore(DEMO_AUTH);
    setDemo(false);
    enter({ name: "signed_out" });
  }, [enter, local, demo]);

  const sendStory = useCallback(
    async (d: Draft) => {
      const row = {
        client_id: d.client_id,
        headline: d.headline.trim(),
        body: d.body.trim(),
        slug_subject: d.slug_subject.trim() || null,
        story_type: d.story_type || null,
        notes: d.notes.trim() || null,
        urgent: d.urgent,
      };
      if (local) {
        await wait(1200);
        const list = demoLoad();
        if (!list.some((s) => s.client_id === row.client_id)) {
          const now = new Date().toISOString();
          const story: Submission = { id: row.client_id, client_id: row.client_id, headline: row.headline, story_type: row.story_type, urgent: row.urgent, created_at: now, status: "sent", status_note: null, slug: null, ftp_folder: null, status_at: null };
          writeStore(DEMO_STORIES, [story, ...list]);
        }
        await refresh();
        return;
      }
      // Only the text columns: user_id comes from the login (auth.uid()), the rest is the office's.
      // A long timeout so slow networks can finish; a retry after it is safe (same client_id).
      const { error } = await supabase().from("submissions").insert(row).abortSignal(timeoutSignal(45_000));
      // 23505 on (user_id, client_id): an earlier tap already stored this story.
      if (error && error.code !== "23505") {
        if (isNetworkError(error)) throw new Error("No connection, or no answer from the server. Your story is kept on this phone; sending again will not store it twice.");
        if (error.code === "42501") throw new Error(NOT_SET_UP);
        if (error.code === "23514")
          throw new Error(`The headline and story must not be empty. Limits: headline ${LIMITS.headline}, story ${LIMITS.body}, slug keywords ${LIMITS.slugSubject}, notes ${LIMITS.notes} characters.`);
        throw new Error("The server did not take it. Your story is kept on this phone.");
      }
      void refresh();
    },
    [refresh, local]
  );

  const changePassword = useCallback(async (password: string) => {
    if (local) {
      await wait(800);
      return;
    }
    const { error } = await supabase().auth.updateUser({ password });
    if (!error) return;
    if (isNetworkError(error)) throw new Error(NO_CONNECTION);
    if (error.code === "same_password") throw new Error("That is your current password. Choose a new one.");
    if (error.code === "weak_password") throw new Error("That password is too easy to guess. Choose a longer one.");
    if (error.code === "reauthentication_needed") throw new Error("Sign out, sign in again, then change your password.");
    throw new Error(error.message || "Could not change the password.");
  }, [local]);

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
    live: !local,
    userId: phase.userId,
    profile: phase.profile,
    stories,
    storiesState,
    refresh,
    sendStory,
    changePassword,
    logout,
  };

  return (
    <AppContext.Provider value={value}>
      <div className="relative mx-auto min-h-dvh max-w-lg md:flex md:max-w-none">
        <SideNav />
        {/* Keyed by user: another reporter signing in gets a fresh Send page with their own draft */}
        <main key={phase.userId} className="min-w-0 pb-28 md:flex-1 md:pb-12">
          <div className="md:mx-auto md:max-w-5xl">{children}</div>
        </main>
        <BottomNav />
      </div>
    </AppContext.Provider>
  );
}

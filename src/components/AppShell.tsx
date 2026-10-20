"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";
import BottomNav from "@/components/BottomNav";
import LoginPage from "@/components/LoginPage";
import { api, API_URL, apiEnabled, ApiMe, ApiReport, setCsrf, uploadFile } from "@/lib/api";

export interface Report {
  id: string;
  headline: string;
  description: string;
  image: string | null;
  comments: string;
  tags: string[];
  timestamp: string;
  status: "draft" | "submitted" | "reviewing" | "published" | "rejected";
}

/** What the upload form sends */
export interface NewReport {
  headline: string;
  description: string;
  comments: string;
  tags: string[];
  file: File | null;
  /** Object URL of the photo, shown in the list while this session lasts */
  preview: string | null;
}

export interface Profile {
  name: string;
  place: string;
}

interface AppContextType {
  loggedIn: boolean;
  /** Throws with a message to show ("Wrong username or password.") */
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  reports: Report[];
  /** Throws with a message to show; onProgress gets the upload percentage */
  submitReport: (r: NewReport, onProgress: (percent: number) => void) => Promise<void>;
  profile: Profile | null;
  /** True when reports go to the real newsroom backend */
  live: boolean;
}

const AppContext = createContext<AppContextType>({
  loggedIn: false,
  login: async () => {},
  logout: () => {},
  reports: [],
  submitReport: async () => {},
  profile: null,
  live: false,
});

export const useApp = () => useContext(AppContext);

const DEMO_PROFILE: Profile = { name: "John Doe", place: "Delhi NCR" };

const DEMO_REPORTS: Report[] = [
  {
    id: "1",
    headline: "NEET Protest Escalates Outside Parliament, Police Deployed",
    description: "Thousands of students gathered outside Parliament House demanding reforms to the NEET examination system. Police barricades were set up along the main approach road. Protest leaders claim over 15,000 participants from 12 states.",
    image: "https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?w=600&h=400&fit=crop",
    comments: "Editor note: get official police statement",
    tags: ["NEET Protest", "Politics", "Breaking News"],
    timestamp: new Date(Date.now() - 120000).toISOString(),
    status: "reviewing",
  },
  {
    id: "2",
    headline: "Massive Waterlogging in South Delhi After Overnight Rain",
    description: "Multiple areas in South Delhi including Saket, Malviya Nagar, and Hauz Khas are severely waterlogged after 120mm of rainfall overnight. Traffic at standstill on main roads. Municipal teams dispatched.",
    image: null,
    comments: "",
    tags: ["Local", "Breaking News"],
    timestamp: new Date(Date.now() - 1080000).toISOString(),
    status: "submitted",
  },
  {
    id: "3",
    headline: "State Education Minister Announces Free Coaching for NEET Aspirants",
    description: "In response to ongoing protests, the state education minister announced a government-funded free coaching program for 50,000 NEET aspirants from economically weaker backgrounds. Funding of ₹200 crore allocated.",
    image: "https://images.unsplash.com/photo-1517457373958-b7bdd4587205?w=600&h=400&fit=crop",
    comments: "Verified with minister’s press office",
    tags: ["NEET Protest", "Education", "Politics"],
    timestamp: new Date(Date.now() - 3600000).toISOString(),
    status: "published",
  },
  {
    id: "4",
    headline: "Wildfire Expands in Ventury County, 200 Homes Evacuated",
    description: "Firefighters are battling a rapidly spreading wildfire in Ventura County. Over 200 homes have been evacuated as containment remains at 15%. Governor has declared a state of emergency.",
    image: "https://images.unsplash.com/photo-1473448912268-2022ce9509d8?w=600&h=400&fit=crop",
    comments: "Check with county fire dept for latest numbers",
    tags: ["Environment", "Breaking News"],
    timestamp: new Date(Date.now() - 7200000).toISOString(),
    status: "reviewing",
  },
];

// Photos picked in this session, by report id: the backend does not send pictures back to the portal
const previews = new Map<string, string>();

function toReport(r: ApiReport): Report {
  return { id: r.id, headline: r.headline, description: r.body ?? "", image: previews.get(r.id) ?? null, comments: "", tags: r.tags, timestamp: r.received_at, status: r.status };
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [loggedIn, setLoggedIn] = useState(false);
  const [checking, setChecking] = useState(true);
  const [reports, setReports] = useState<Report[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);

  const loadReports = useCallback(async () => {
    const { items } = await api<{ items: ApiReport[] }>("/reporter/items");
    setReports(items.map(toReport));
  }, []);

  /** A signed-in backend session: only reporter logins can use the portal. */
  const accept = useCallback(
    async (me: ApiMe) => {
      if (!me.reporter) throw new Error("This login is not linked to a reporter. Ask the desk to set you up.");
      setCsrf(me.csrf_token);
      setProfile({ name: me.reporter.name, place: me.reporter.district ?? me.reporter.city_code });
      await loadReports();
      setLoggedIn(true);
    },
    [loadReports]
  );

  // Restore the session: the backend's cookie, or the demo flag in this browser
  useEffect(() => {
    if (apiEnabled) {
      api<ApiMe>("/me")
        .then(accept)
        .catch(() => undefined)
        .finally(() => setChecking(false));
      return;
    }
    const restore = window.setTimeout(() => {
      if (localStorage.getItem("newsreport_auth") === "true") setLoggedIn(true);
      const stored = localStorage.getItem("newsreport_reports");
      if (stored) {
        try {
          setReports(JSON.parse(stored));
        } catch {}
      } else {
        localStorage.setItem("newsreport_reports", JSON.stringify(DEMO_REPORTS));
        setReports(DEMO_REPORTS);
      }
      setProfile(DEMO_PROFILE);
      setChecking(false);
    }, 0);
    return () => window.clearTimeout(restore);
  }, [accept]);

  // Live status: the desk approving or rejecting a report updates it here
  useEffect(() => {
    if (!apiEnabled || !loggedIn) return;
    const events = new EventSource(`${API_URL}/events?app=reporter`, { withCredentials: true });
    const reload = () => loadReports().catch(() => undefined);
    events.addEventListener("report.status", reload);
    return () => events.close();
  }, [loggedIn, loadReports]);

  const login = useCallback(
    async (username: string, password: string) => {
      if (apiEnabled) {
        await accept(await api<ApiMe>("/auth/login", { method: "POST", body: { username, password } }));
        return;
      }
      // Demo: any password of three or more characters
      await new Promise((r) => setTimeout(r, 1000));
      if (password.length < 3) throw new Error("Invalid credentials");
      localStorage.setItem("newsreport_auth", "true");
      setLoggedIn(true);
    },
    [accept]
  );

  const logout = useCallback(() => {
    if (apiEnabled) api("/auth/logout", { method: "POST" }).catch(() => undefined);
    else localStorage.removeItem("newsreport_auth");
    setLoggedIn(false);
    setReports([]);
  }, []);

  const submitReport = useCallback(
    async (r: NewReport, onProgress: (percent: number) => void) => {
      if (!apiEnabled) {
        await new Promise((res) => setTimeout(res, 1200));
        const report: Report = { headline: r.headline, description: r.description, image: r.preview, comments: r.comments, tags: r.tags, status: "submitted", id: crypto.randomUUID(), timestamp: new Date().toISOString() };
        setReports((prev) => {
          const updated = [report, ...prev];
          localStorage.setItem("newsreport_reports", JSON.stringify(updated));
          return updated;
        });
        return;
      }
      // 1. the report and its file list, 2. each file straight to storage, 3. submit
      const files = r.file ? [{ name: r.file.name, size: r.file.size, content_type: r.file.type || "application/octet-stream" }] : [];
      const created = await api<{ item: ApiReport; uploads: { upload_url: string }[] }>("/reporter/items", {
        method: "POST",
        body: { headline: r.headline, body: r.description, notes: r.comments || undefined, tags: r.tags, files },
      });
      if (r.file && created.uploads[0]) await uploadFile(created.uploads[0].upload_url, r.file, onProgress);
      if (r.preview) previews.set(created.item.id, r.preview);
      await api(`/reporter/items/${created.item.id}/submit`, { method: "POST" });
      await loadReports();
    },
    [loadReports]
  );

  if (checking) {
    return (
      <div className="min-h-dvh bg-white flex items-center justify-center">
        <div className="w-10 h-10 border-[3px] border-gray-200 border-t-black rounded-full animate-spin" />
      </div>
    );
  }

  if (!loggedIn) {
    return <LoginPage onLogin={login} live={apiEnabled} />;
  }

  return (
    <AppContext.Provider value={{ loggedIn, login, logout, reports, submitReport, profile, live: apiEnabled }}>
      <div className="mx-auto max-w-lg min-h-dvh relative">
        <main className="pb-20">{children}</main>
        <BottomNav />
      </div>
    </AppContext.Provider>
  );
}

"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";
import BottomNav from "@/components/BottomNav";
import LoginPage from "@/components/LoginPage";

export interface Report {
  id: string;
  headline: string;
  description: string;
  image: string | null;
  comments: string;
  tags: string[];
  timestamp: string;
  status: "draft" | "submitted" | "reviewing" | "published";
}

interface AppContextType {
  loggedIn: boolean;
  login: () => void;
  logout: () => void;
  reports: Report[];
  addReport: (r: Omit<Report, "id" | "timestamp">) => void;
}

const AppContext = createContext<AppContextType>({
  loggedIn: false,
  login: () => {},
  logout: () => {},
  reports: [],
  addReport: () => {},
});

export const useApp = () => useContext(AppContext);

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [loggedIn, setLoggedIn] = useState(false);
  const [checking, setChecking] = useState(true);
  const [reports, setReports] = useState<Report[]>([]);

  useEffect(() => {
    const restore = window.setTimeout(() => {
      const auth = localStorage.getItem("newsreport_auth");
      if (auth === "true") setLoggedIn(true);
      const stored = localStorage.getItem("newsreport_reports");
      if (stored) {
        try { setReports(JSON.parse(stored)); } catch {}
      } else {
      const seed: Report[] = [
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
          description: "In response to ongoing protests, the state education minister announced a government-funded free coaching program for 50,000 NEET aspirants from economically weaker backgrounds. Funding of \u20B9200 crore allocated.",
          image: "https://images.unsplash.com/photo-1517457373958-b7bdd4587205?w=600&h=400&fit=crop",
          comments: "Verified with minister\u2019s press office",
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
        localStorage.setItem("newsreport_reports", JSON.stringify(seed));
        setReports(seed);
      }
      setChecking(false);
    }, 0);
    return () => window.clearTimeout(restore);
  }, []);

  const login = useCallback(() => {
    localStorage.setItem("newsreport_auth", "true");
    setLoggedIn(true);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("newsreport_auth");
    setLoggedIn(false);
  }, []);

  const addReport = useCallback((r: Omit<Report, "id" | "timestamp">) => {
    const newReport: Report = {
      ...r,
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
    };
    setReports((prev) => {
      const updated = [newReport, ...prev];
      localStorage.setItem("newsreport_reports", JSON.stringify(updated));
      return updated;
    });
  }, []);

  if (checking) {
    return (
      <div className="min-h-dvh bg-white flex items-center justify-center">
        <div className="w-10 h-10 border-[3px] border-gray-200 border-t-black rounded-full animate-spin" />
      </div>
    );
  }

  if (!loggedIn) {
    return <LoginPage onLogin={login} />;
  }

  return (
    <AppContext.Provider value={{ loggedIn, login, logout, reports, addReport }}>
      <div className="mx-auto max-w-lg min-h-dvh relative">
        <main className="pb-20">{children}</main>
        <BottomNav />
      </div>
    </AppContext.Provider>
  );
}

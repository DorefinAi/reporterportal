"use client";

import { useState } from "react";
import { useApp } from "@/components/AppShell";
import {
  Pencil,
  CheckCircle,
  Camera,
  Eye,
  Bookmark,
  Bell,
  Moon,
  Globe,
  HelpCircle,
  Info,
  ChevronRight,
  Shield,
  MapPin,
  Calendar,
  LogOut,
} from "lucide-react";

const stats = [
  { label: "Reports", value: "dynamic", color: "text-black" },
  { label: "Published", value: "18", color: "text-green-600" },
  { label: "Views", value: "12.4K", color: "text-blue-600" },
  { label: "Saved", value: "36", color: "text-gray-500" },
];

const achievements = [
  { title: "First Report", desc: "Submitted your first news report", icon: "\u{1F4DD}", done: true },
  { title: "Verified Reporter", desc: "Identity verified by the editorial team", icon: "\u2705", done: true },
  { title: "Trending Author", desc: "A report reached trending status", icon: "\u{1F525}", done: true },
  { title: "10 Published", desc: "10 reports published by editors", icon: "\u{1F4F0}", done: true },
  { title: "50 Reports", desc: "Submit 50 total reports", icon: "\u{1F3AF}", done: false, progress: 48 },
  { title: "Community Top", desc: "Reach top 10 reporters this month", icon: "\u{1F3C6}", done: false, progress: 62 },
];

const recentActivity = [
  { text: "Your report was published", time: "2 hrs ago", color: "bg-green-500" },
  { text: "Editor commented on your report", time: "5 hrs ago", color: "bg-blue-500" },
  { text: "Your report reached 1K views", time: "1 day ago", color: "bg-amber-500" },
  { text: "New achievement unlocked: Trending Author", time: "2 days ago", color: "bg-purple-500" },
  { text: "Report submitted for review", time: "3 days ago", color: "bg-gray-400" },
];

const settingsList = [
  { icon: Bookmark, label: "Saved Reports", badge: "36" },
  { icon: Eye, label: "View History", badge: "" },
  { icon: Shield, label: "Privacy & Security", badge: "" },
  { icon: Globe, label: "Language", badge: "English" },
  { icon: HelpCircle, label: "Help & Support", badge: "" },
  { icon: Info, label: "About", badge: "v1.0.0" },
];

export default function ProfilePage() {
  const { logout, reports } = useApp();
  const [editOpen, setEditOpen] = useState(false);
  const [notifications, setNotifications] = useState(true);
  const [darkMode, setDarkMode] = useState(false);

  return (
    <div className="min-h-dvh bg-[#f5f5f5] pb-24">
      {/* Header Card */}
      <div className="bg-white border-b border-gray-200">
        <div className="px-4 pt-4 pb-5">
          {/* Top Bar */}
          <div className="flex items-center justify-between mb-5">
            <h1 className="text-lg font-bold">Profile</h1>
            <button onClick={() => setEditOpen(true)} className="p-1.5 rounded-full hover:bg-gray-100 press-effect">
              <Pencil size={18} className="text-gray-500" />
            </button>
          </div>

          {/* Avatar + Info */}
          <div className="flex flex-col items-center">
            <div className="relative mb-3">
              <div className="w-[72px] h-[72px] rounded-full bg-red-600 flex items-center justify-center text-white text-2xl font-bold">
                JD
              </div>
              <div className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-green-600 border-2 border-white flex items-center justify-center">
                <CheckCircle size={12} className="text-white" />
              </div>
            </div>

            <h2 className="text-base font-bold">John Doe</h2>
            <p className="text-sm text-gray-500">@johndoe</p>

            <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-50 border border-green-200 rounded-full px-2.5 py-0.5">
              <CheckCircle size={13} /> Verified Reporter
            </span>

            <div className="flex gap-2 mt-2.5">
              <span className="inline-flex items-center gap-1 text-xs text-gray-500 border border-gray-200 rounded-full px-2.5 py-1">
                <MapPin size={12} /> New Delhi, India
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-gray-500 border border-gray-200 rounded-full px-2.5 py-1">
                <Calendar size={12} /> Joined Mar 2025
              </span>
            </div>
          </div>

          {/* Stats Row */}
          <div className="flex items-center justify-around mt-5 pt-5 border-t border-gray-100">
            {stats.map((s) => (
              <div key={s.label} className="text-center">
                <p className={`text-lg font-bold leading-none ${s.color}`}>{s.value}</p>
                <p className="text-[11px] text-gray-500 mt-1">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Achievements */}
      <div className="mx-3 mt-3 bg-white rounded-2xl border border-gray-100 p-3.5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold">Achievements</h3>
          <span className="text-xs text-gray-400">4 / 6</span>
        </div>
        <div className="space-y-2.5">
          {achievements.map((a) => (
            <div key={a.title} className={`flex items-center gap-3 p-2.5 rounded-xl border ${a.done ? "bg-gray-50 border-gray-200" : "bg-white border-gray-100 opacity-70"}`}>
              <span className="text-xl">{a.icon}</span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold leading-tight">{a.title}</p>
                <p className="text-[10px] text-gray-500">{a.desc}</p>
                {!a.done && a.progress !== undefined && (
                  <div className="mt-1.5 h-[3px] bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-red-600 rounded-full" style={{ width: `${a.progress}%` }} />
                  </div>
                )}
              </div>
              {a.done && (
                <div className="w-5 h-5 rounded-full bg-green-50 flex items-center justify-center shrink-0">
                  <CheckCircle size={12} className="text-green-600" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="mx-3 mt-3 bg-white rounded-2xl border border-gray-100 p-3.5">
        <h3 className="text-sm font-bold mb-3">Recent Activity</h3>
        <div>
          {recentActivity.map((item, i) => (
            <div key={i}>
              <div className="flex items-start gap-3 py-3">
                <div className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${item.color}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium leading-relaxed">{item.text}</p>
                  <p className="text-[10px] text-gray-400 mt-0.5">{item.time}</p>
                </div>
              </div>
              {i < recentActivity.length - 1 && <div className="border-t border-gray-100" />}
            </div>
          ))}
        </div>
      </div>

      {/* Settings */}
      <div className="mx-3 mt-3 bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {/* Toggle Rows */}
        <div className="flex items-center gap-3 px-4 py-3.5">
          <Bell size={20} className="text-gray-500" />
          <span className="flex-1 text-sm font-medium">Notifications</span>
          <button
            onClick={() => setNotifications(!notifications)}
            className={`relative w-11 h-6 rounded-full transition-colors ${notifications ? "bg-red-600" : "bg-gray-300"}`}
          >
            <div className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${notifications ? "translate-x-5" : ""}`} />
          </button>
        </div>
        <div className="border-t border-gray-100 mx-4" />

        <div className="flex items-center gap-3 px-4 py-3.5">
          <Moon size={20} className="text-gray-500" />
          <span className="flex-1 text-sm font-medium">Dark Mode</span>
          <button
            onClick={() => setDarkMode(!darkMode)}
            className={`relative w-11 h-6 rounded-full transition-colors ${darkMode ? "bg-red-600" : "bg-gray-300"}`}
          >
            <div className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${darkMode ? "translate-x-5" : ""}`} />
          </button>
        </div>
        <div className="border-t border-gray-100 mx-4" />

        {/* Menu Rows */}
        {settingsList.map((item, i) => {
          const Icon = item.icon;
          return (
            <div key={item.label}>
              <div className="flex items-center gap-3 px-4 py-3.5">
                <Icon size={20} className="text-gray-500" />
                <span className="flex-1 text-sm font-medium">{item.label}</span>
                {item.badge && <span className="text-xs text-gray-400">{item.badge}</span>}
                <ChevronRight size={18} className="text-gray-300" />
              </div>
              {i < settingsList.length - 1 && <div className="border-t border-gray-100 mx-4" />}
            </div>
          );
        })}
      </div>

      {/* Sign Out */}
      <div className="mx-3 mt-3">
        <button
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-semibold text-red-600 bg-red-50 border border-red-200 press-effect hover:bg-red-100 transition-colors"
        >
          <LogOut size={18} /> Sign Out
        </button>
      </div>

      <p className="text-center text-[10px] text-gray-400 mt-4 mb-6">NewsReport v1.0.0 &middot; Made for reporters</p>

      {/* Edit Profile Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setEditOpen(false)} />
          <div className="relative w-full max-w-lg bg-white rounded-t-3xl p-5 pb-8 animate-in slide-in-from-bottom duration-200">
            <div className="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-4" />
            <h3 className="text-base font-bold mb-4">Edit Profile</h3>

            <div className="flex flex-col items-center mb-5">
              <div className="w-14 h-14 rounded-full bg-red-600 flex items-center justify-center text-white text-lg font-bold mb-2">JD</div>
              <button className="flex items-center gap-1 text-xs font-semibold text-red-600">
                <Camera size={14} /> Change Photo
              </button>
            </div>

            <div className="space-y-3 mb-5">
              <div>
                <label className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Display Name</label>
                <div className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-medium">John Doe</div>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Bio</label>
                <div className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-500">
                  Citizen reporter covering local news and politics in Delhi NCR.
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button onClick={() => setEditOpen(false)} className="flex-1 py-3 rounded-xl text-sm font-semibold text-gray-500 bg-gray-100 press-effect">
                Cancel
              </button>
              <button onClick={() => setEditOpen(false)} className="flex-1 py-3 rounded-xl text-sm font-semibold text-white bg-red-600 press-effect hover:bg-red-700">
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

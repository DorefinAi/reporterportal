"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { FileText, Plus, User, type LucideIcon } from "lucide-react";

interface Tab {
  href: string;
  label: string;
  icon?: LucideIcon;
  accent?: boolean;
}

const tabs: Tab[] = [
  { href: "/", label: "Reports", icon: FileText },
  { href: "/upload", label: "Submit", accent: true },
  { href: "/profile", label: "Profile", icon: User },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50">
      {/* Semi-circle button sitting above the nav */}
      <div className="flex justify-center -mb-6 relative z-10">
        <Link href="/upload" className="press-effect">
          <div className="w-14 h-14 rounded-full bg-brand flex items-center justify-center shadow-xl shadow-black/20 border-4 border-background">
            <Plus className="w-6 h-6 text-white" strokeWidth={3} />
          </div>
        </Link>
      </div>

      {/* Nav bar */}
      <nav
        className="bg-card/95 backdrop-blur-lg border-t border-border relative"
        style={{ paddingBottom: "var(--safe-bottom)" }}
      >
        {/* Notch cutout behind the button */}
        <div className="absolute -top-6 left-1/2 -translate-x-1/2 w-20 h-6 bg-card/95 backdrop-blur-lg rounded-t-3xl" />

        <div className="flex items-center justify-around max-w-lg mx-auto h-16 pt-1">
          {tabs.map((tab) => {
            if (tab.accent) return null;
            const active = pathname === tab.href;
            const Icon = tab.icon!;

            return (
              <Link
                key={tab.href}
                href={tab.href}
                className="flex flex-col items-center justify-center py-1 press-effect min-w-[56px]"
              >
                <Icon
                  className={`w-6 h-6 transition-colors ${
                    active ? "text-brand" : "text-gray-400"
                  }`}
                  strokeWidth={active ? 2.5 : 2}
                />
                <span
                  className={`text-[10px] mt-0.5 transition-colors ${
                    active ? "text-brand font-semibold" : "text-gray-400"
                  }`}
                >
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

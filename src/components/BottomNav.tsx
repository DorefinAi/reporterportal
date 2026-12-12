"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { PenLine, Plus, User, type LucideIcon } from "lucide-react";

export default function BottomNav() {
  const pathname = usePathname();
  // "/" is the Send form; "/upload" is the same form under its older address.
  const sendActive = pathname === "/" || pathname === "/upload";

  const tabs: { href: string; label: string; icon: LucideIcon; active: boolean }[] = [
    { href: "/", label: "Send", icon: PenLine, active: sendActive },
    { href: "/profile", label: "Profile", icon: User, active: pathname === "/profile" },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 md:hidden">
      {/* The Send button sits in a notch above the bar */}
      <div className="relative z-10 -mb-6 flex justify-center">
        <Link href="/" aria-label="Send a story" aria-current={sendActive ? "page" : undefined} className="press-effect rounded-full">
          <span className={`flex h-14 w-14 items-center justify-center rounded-full border-4 border-background shadow-xl shadow-black/20 ${sendActive ? "bg-signal" : "bg-brand"}`}>
            <Plus className="h-6 w-6 text-white" strokeWidth={3} aria-hidden="true" />
          </span>
        </Link>
      </div>

      <nav aria-label="Main" className="relative border-t border-border bg-card/95 backdrop-blur-lg" style={{ paddingBottom: "var(--safe-bottom)" }}>
        <div className="absolute -top-6 left-1/2 h-6 w-20 -translate-x-1/2 rounded-t-3xl bg-card/95 backdrop-blur-lg" aria-hidden="true" />
        <div className="mx-auto flex h-16 max-w-lg items-center justify-around pt-1">
          {tabs.map(({ href, label, icon: Icon, active }) => (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className="flex min-h-12 min-w-[72px] flex-col items-center justify-center py-1 press-effect">
              <Icon className={`h-6 w-6 transition-colors ${active ? "text-brand" : "text-muted"}`} strokeWidth={active ? 2.5 : 2} aria-hidden="true" />
              <span className={`mt-0.5 text-[11px] transition-colors ${active ? "font-semibold text-brand" : "text-muted"}`}>{label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}

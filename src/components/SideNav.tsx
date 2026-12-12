"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus, User, type LucideIcon } from "lucide-react";
import { useApp } from "@/components/AppShell";

// Same destinations as the phone tab bar, shown as a sidebar on laptops and desktops.
const items: { href: string; label: string; icon: LucideIcon; sendPage?: boolean }[] = [
  { href: "/", label: "Send a story", icon: Plus, sendPage: true },
  { href: "/profile", label: "Profile", icon: User },
];

export default function SideNav() {
  const pathname = usePathname();
  const { profile } = useApp();

  return (
    <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col md:border-r md:border-border md:bg-card">
      <div className="px-6 pb-8 pt-9">
        <img src="/brand/logo.png" alt="1st India News" className="h-12 w-auto" />
        <p className="mt-3 text-xl font-black tracking-[-0.03em] text-brand">First Reporter</p>
      </div>

      <nav aria-label="Main" className="flex flex-col gap-2 px-3">
        {items.map(({ href, label, icon: Icon, sendPage }) => {
          const active = sendPage ? pathname === "/" || pathname === "/upload" : pathname === href;
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={`flex min-h-12 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors press-effect ${active ? "bg-brand text-white" : "text-foreground hover:bg-background"}`}>
              <Icon className="h-5 w-5" strokeWidth={active ? 2.5 : 2} aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto border-t border-border px-6 py-5">
        <p className="truncate text-sm font-bold text-foreground">{profile.name_hi || profile.name}</p>
        {profile.district && <p className="mt-0.5 text-xs text-muted">{profile.district}</p>}
      </div>
    </aside>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "./LangProvider";

type Item = { href: string; label: string; match: string[]; icon: string };

/** Phone only: a floating pill with the four places people go most. Hidden on desktop and while a building sheet is open. */
const ITEMS: Item[] = [
  { href: "/map", label: "Map", match: ["/map"], icon: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14" },
  { href: "/buildings", label: "Buildings", match: ["/buildings", "/building", "/community", "/communities"], icon: "M5 21V8l7-4 7 4v13M9 21v-5h6v5M9 11h.01M15 11h.01" },
  { href: "/compare", label: "Compare", match: ["/compare"], icon: "M8 3 4 7l4 4M4 7h12m0 6 4 4-4 4m4-4H8" },
  { href: "/tools", label: "Tools", match: ["/tools", "/own", "/rent", "/buy", "/invest"], icon: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.3-.5-.5-2.3 2.3-2.7Z" },
];

export default function BottomNav() {
  const t = useT();
  const path = usePathname();
  return (
    <nav aria-label={t("Phone navigation")} data-bottom-nav className="glass fixed inset-x-0 bottom-2 z-30 mx-auto flex h-14 w-[min(19.5rem,calc(100%-1.5rem))] items-center justify-around rounded-full p-1 md:hidden [html[data-building-selected]_&]:hidden [html[data-community-selected]_&]:hidden">
      {ITEMS.map((it) => {
        const on = it.match.some((m) => path === m || path.startsWith(`${m}/`));
        return (
          <Link key={it.href} href={it.href} aria-current={on ? "page" : undefined}
            className={`flex h-12 min-w-[4.25rem] flex-col items-center justify-center gap-0.5 rounded-full px-2 text-[10.5px] font-semibold transition-colors ${on ? "bg-[var(--brand-teal)] text-white" : "text-[#0f2742]"}`}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={it.icon} /></svg>
            {t(it.label)}
          </Link>
        );
      })}
    </nav>
  );
}

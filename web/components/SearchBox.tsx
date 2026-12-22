"use client";

import { SoapBubbleSearch } from "./soap-bubble";
import FlagChips from "./PlacementFlags";
import { usePathname, useRouter } from "next/navigation";
import { useT } from "./LangProvider";
import { FACILITIES } from "@/lib/facilities";
import { A_PLACE, facilityIntent, NEAR_RADIUS_M } from "@/lib/mapFilter";
import { useEffect, useId, useRef, useState } from "react";

type Hit = { kind: "building" | "community" | "developer" | "facility" | "cluster"; slug: string; name: string; community: string | null; placed?: boolean; unplaced?: boolean; likelyOffPlan?: boolean };
const KIND_LABEL: Record<Hit["kind"], string> = { building: "", community: "Area", developer: "Developer", facility: "Map search", cluster: "Villa cluster" };

/** `mapMode`: on the map page a building result opens its card on the map instead of leaving for its page. */
export default function SearchBox({ autoFocus = false, placeholder = "Search a building or area", mapMode: mapModeProp = false, variant }: { autoFocus?: boolean; placeholder?: string; mapMode?: boolean; variant?: "hero" | "quiet" }) {
  const router = useRouter();
  const t = useT();
  const pathname = usePathname();
  const mapMode = mapModeProp || pathname === "/map"; // on the map, results act on the map and never leave it
  const [q, setQ] = useState("");
  const [found, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [doneFor, setDoneFor] = useState(""); // the query the shown results belong to
  const listId = useId();
  // "near a metro" style searches: suggestions made here, no request needed.
  const intents: Hit[] = facilityIntent(q).map((id) => ({
    kind: "facility", slug: id, name: t("Buildings within {km} km of {place}", { km: NEAR_RADIUS_M[id] / 1000, place: t(A_PLACE[id]) }), community: t(FACILITIES.find((f) => f.id === id)!.label),
  }));
  const hits = [...intents, ...found];
  // Say so when nothing (or nothing close) matches, instead of an empty or unrelated-looking list.
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const ready = doneFor === q && q.trim().length >= 2;
  const nq = norm(q);
  const noMatch = ready && intents.length === 0 && found.length === 0;
  const noExact = ready && found.length > 0 && !found.some((h) => norm(h.name).includes(nq));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) {
      setHits([]);
      setDoneFor("");
      return;
    }
    const ctrl = new AbortController();
    timer.current = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d: { results: Hit[] }) => {
          setHits(d.results ?? []);
          setDoneFor(q);
          setActive(-1);
          setOpen(true);
        })
        .catch(() => {});
    }, 180);
    return () => ctrl.abort();
  }, [q]);

  // On the map, keep the colour layer and compare list while the search changes what is shown.
  const mapHref = (set: Record<string, string>) => {
    const sp = new URLSearchParams();
    if (pathname === "/map") {
      const cur = new URLSearchParams(window.location.search);
      for (const k of ["m", "compare", "f"]) if (cur.get(k)) sp.set(k, cur.get(k)!);
    }
    for (const [k, v] of Object.entries(set)) sp.set(k, v);
    return `/map?${sp}`;
  };
  const href = (h: Hit) =>
    h.kind === "building" ? (mapMode ? mapHref({ building: h.slug }) : `/building/${h.slug}`)
    : h.kind === "facility" ? mapHref({ f: `near:${h.slug}` })
    : h.kind === "developer" ? mapHref({ f: `dev:${h.slug}` })
    : h.kind === "cluster" ? (mapMode && h.placed ? mapHref({ villa: h.slug }) : `/villas/${h.slug}`)
    : mapMode ? mapHref({ f: /^\d+$/.test(h.slug) ? `area:${h.slug}` : `master:${h.slug}` }) : `/community/${h.slug}`;
  const go = (h: Hit) => {
    setOpen(false);
    setQ("");
    router.push(href(h));
  };

  const inputProps = {
    role: "combobox",
    "aria-expanded": open && hits.length > 0,
    "aria-controls": listId,
    "aria-label": t("Search buildings and areas"),
    autoFocus,
    value: q,
    placeholder,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setQ(e.target.value),
    onFocus: () => hits.length && setOpen(true),
    onBlur: () => setTimeout(() => setOpen(false), 150),
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
      else if (e.key === "Enter") {
        const h = hits[active] ?? hits[0];
        if (h) { e.preventDefault(); go(h); }
        else if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
      } else if (e.key === "Escape") setOpen(false);
    },
  };

  return (
    <div className="relative">
      {mapMode ? (
        <input type="search" {...inputProps} className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-base outline-none sm:text-sm focus:border-[var(--accent)]" />
      ) : variant ? (
        <>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute start-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--ink-muted)]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input type="search" {...inputProps} className={`search-pill ${variant === "quiet" ? "search-pill-quiet" : ""}`} />
        </>
      ) : (
        <SoapBubbleSearch {...inputProps} className="bubble-search" />
      )}
      {open && noMatch && (
        <div role="status" className="glass-menu absolute inset-x-0 top-full z-30 mt-2 px-4 py-3 text-sm text-[#0f2742]">
          <p>{t("No match for “{q}”. It may not have a page yet.", { q: q.trim() })}</p>
          <a href="/communities" className="mt-1 inline-block text-[var(--accent)] underline">{t("Browse all areas")}</a>
        </div>
      )}
      {open && hits.length > 0 && (
        <ul id={listId} role="listbox" className="glass-menu absolute inset-x-0 top-full z-30 mt-2 max-h-80 overflow-auto py-2 text-sm text-[#0f2742]">
          {noExact && <li role="presentation" className="px-4 py-1.5 text-xs text-[#5b6b80]">{t("No exact match for “{q}”. Closest results:", { q: q.trim() })}</li>}
          {hits.map((h, i) => (
            <li key={`${h.kind}-${h.slug}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(h)}
                className={`flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2 text-start ${i === active ? "bg-[#e0f2fe]" : ""} hover:bg-[#e0f2fe]`}
              >
                <span className="min-w-0 break-words">{h.name}{h.kind === "building" && h.unplaced && <FlagChips likelyOffPlan={!!h.likelyOffPlan} />}</span>
                <span className="shrink-0 text-xs text-[#5b6b80]">{h.kind === "building" ? h.community : h.kind === "cluster" ? `${t("Villa cluster")}${h.community ? ` · ${h.community}` : ""}` : t(KIND_LABEL[h.kind])}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

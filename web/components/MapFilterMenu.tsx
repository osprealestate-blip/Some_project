"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { useT } from "./LangProvider";
import { FACILITIES } from "@/lib/facilities";
import { KIND_FILTER_GROUPS, KIND_LABEL } from "@/lib/buildingKind";
import { filterParam, parseFilter, USE_FILTERS, type MapFilter } from "@/lib/mapFilter";

const UNDER: [string, string][] = [["1000000", "Under AED 1M"], ["1500000", "Under AED 1.5M"], ["2500000", "Under AED 2.5M"], ["5000000", "Under AED 5M"]];

function summary(f: MapFilter, t: (k: string) => string): string {
  if (f.type === "use") return t(USE_CHIP[f.value as keyof typeof USE_CHIP] ?? String(f.value));
  if (f.type === "kind") return t(KIND_LABEL[f.value as keyof typeof KIND_LABEL] ?? String(f.value));
  if (f.type === "under") return t(UNDER.find(([v]) => v === f.value)?.[1] ?? String(f.value));
  if (f.type === "near") return t(FACILITIES.find((x) => x.id === f.value)?.label ?? String(f.value));
  return String(f.value);
}

const USE_CHIP = { residential: "Residential", commercial: "Commercial", mixed: "Mixed-use" } as const;

function setFilter(f: MapFilter | null) {
  const sp = new URLSearchParams(window.location.search);
  if (f) sp.set("f", filterParam(f)); else sp.delete("f");
  window.history.pushState(null, "", `/map${sp.toString() ? `?${sp}` : ""}`);
}

/** "Filters" in the map toolbar. Closed by default; only filters we hold real data for (median price ceiling, distance to places). */
export default function MapFilterMenu() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const applied = parseFilter(useSearchParams().get("f"));
  const [draft, setDraft] = useState<MapFilter | null>(applied);
  const cur = draft;
  useEffect(() => { if (open) setDraft(applied); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);
  // While the filter list is open on a phone, the colour legend steps aside (see globals.css) so the two never overlap.
  useEffect(() => {
    document.documentElement.toggleAttribute("data-filter-open", open);
    return () => document.documentElement.removeAttribute("data-filter-open");
  }, [open]);
  const chip = (on: boolean) => `min-h-9 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors ${on ? "border-[var(--brand-teal)] bg-[var(--brand-teal)] text-white" : "border-[rgb(15_39_66/0.2)] hover:bg-[#e0f2fe]"}`;
  return (
    <div className="shrink-0">
      <button type="button" aria-expanded={open} aria-controls="map-filter-menu" onClick={() => setOpen((o) => !o)} className={`rounded-full px-3 py-1.5 font-medium ${cur ? "bg-[var(--accent)] text-white" : "hover:bg-[var(--grid)]"}`}>
        {t("Filters")}{cur ? " •" : ""}
      </button>
      {open && createPortal(
        <div id="map-filter-menu" role="region" aria-label={t("Map filters")} className="dpi-glass fixed bottom-24 left-1/2 md:left-auto md:right-16 md:translate-x-0 z-20 max-md:bottom-[7.5rem] max-md:z-[35] w-72 max-h-[calc(100dvh-10.5rem)] max-md:max-h-[calc(100dvh-17rem)] max-md:left-[4.5rem] max-md:w-[calc(100vw-5rem)] max-md:translate-x-0 overflow-y-auto overscroll-contain max-w-[calc(100vw-24px)] -translate-x-1/2 md:translate-x-0 rounded-[28px] p-3 text-start">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{t("Building use")}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {USE_FILTERS.map((u) => <button key={u} type="button" aria-pressed={cur?.type === "use" && cur.value === u} className={chip(cur?.type === "use" && cur.value === u)} onClick={() => setDraft({ type: "use", value: u })}>{t(USE_CHIP[u])}</button>)}
          </div>
          {KIND_FILTER_GROUPS.map((g) => (
            <div key={g.title}>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{t(g.title)}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {g.kinds.map((k) => <button key={k} type="button" aria-pressed={cur?.type === "kind" && cur.value === k} className={chip(cur?.type === "kind" && cur.value === k)} onClick={() => setDraft({ type: "kind", value: k })}>{t(KIND_LABEL[k])}</button>)}
              </div>
            </div>
          ))}
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{t("Median sale price")}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {UNDER.map(([v, l]) => <button key={v} type="button" aria-pressed={cur?.type === "under" && cur.value === v} className={chip(cur?.type === "under" && cur.value === v)} onClick={() => setDraft({ type: "under", value: v })}>{t(l)}</button>)}
          </div>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{t("Near a place (straight-line)")}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {FACILITIES.map((f) => <button key={f.id} type="button" aria-pressed={cur?.type === "near" && cur.value === f.id} className={chip(cur?.type === "near" && cur.value === f.id)} onClick={() => setDraft({ type: "near", value: f.id })}>{t(f.label)}</button>)}
          </div>
          <p className="mt-3 text-[11px] leading-snug text-[#5b6b80]">{t("Bedrooms and ready or off-plan are not filterable on the map yet.")}</p>
          <div className="sticky -bottom-3 -mx-3 mt-3 flex items-center gap-2 border-t border-[rgb(15_39_66/0.1)] bg-white/95 px-3 py-3 backdrop-blur">
            <p className="min-w-0 flex-1 truncate text-xs text-[#0f2742]" aria-live="polite">{draft ? `${t("Selected")}: ${summary(draft, t)}` : t("No filter selected")}</p>
            <button type="button" disabled={!draft && !applied} onClick={() => { setDraft(null); setFilter(null); }} className="min-h-11 shrink-0 rounded-full px-3 text-sm font-semibold text-[#0f2742] underline disabled:opacity-40">{t("Reset")}</button>
            <button type="button" onClick={() => { setFilter(draft); setOpen(false); }} className="btn-cta shrink-0 px-5 text-sm">{t("Apply")}</button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

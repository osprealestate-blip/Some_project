"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import type { AskResult, Move } from "@/lib/askPlan";
import { DISCLAIMER } from "@/lib/sources";
import { useT } from "./LangProvider";

const EXAMPLES = ["2 bed in Dubai Marina under 2 million", "Show me Princess Tower", "Yield over 7% near a metro"];

/** Applies a move through the URL, like every other map control, so Back undoes it and the view can be shared. */
function apply(move: Move) {
  if (move.type === "back") { window.history.back(); return; }
  const sp = new URLSearchParams(window.location.search);
  const drop = (...keys: string[]) => keys.forEach((k) => sp.delete(k));
  if (move.type === "building") { drop("f", "v", "community", "villa"); sp.set("building", move.slug); }
  if (move.type === "filter") { drop("building", "v", "community", "villa"); sp.set("f", move.f); }
  if (move.type === "metric") { if (move.m === "psf") sp.delete("m"); else sp.set("m", move.m); drop("v", "community"); }
  if (move.type === "compare") { drop("f", "v", "community", "building"); sp.set("compare", move.slugs.join(",")); }
  if (move.type === "clear") drop("f", "building", "v", "community", "villa");
  // The compare tray reads its list when the map opens, so a comparison reloads the page.
  const url = `/map${sp.toString() ? `?${sp}` : ""}`;
  if (move.type === "compare") window.location.assign(url);
  else window.history.pushState(null, "", url);
}

/** One box on the map for names and questions. The answer card says what happened; `status` is the active filter's pill. */
export default function AskMap({ status }: { status?: ReactNode }) {
  const t = useT();
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(AskResult & { error?: string }) | null>(null);

  async function ask(text: string) {
    if (text.trim().length < 2 || busy) return;
    setQ(text); setBusy(true); setFocus(false);
    (document.activeElement as HTMLElement | null)?.blur();
    try {
      const res = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: text, building: params.get("building") }) });
      if (!res.ok) throw new Error(res.status === 429 ? "rate" : "failed");
      const data = (await res.json()) as AskResult;
      setResult(data);
      if (data.move) apply(data.move);
    } catch (e) {
      setResult({ error: (e as Error).message === "rate" ? t("Too many questions. Try again in a minute.") : t("That did not work. Try again.") } as AskResult & { error: string });
    } finally {
      setBusy(false);
    }
  }

  const a = result?.answer;
  // A building that was just opened has its own card with the same figures, so the answer steps aside.
  const shown = result && !(result.move?.type === "building" && a?.intent !== "service_charge") ? result : null;
  const chip = "rounded-full border border-[#0f2742]/15 bg-white px-2.5 py-1 text-xs font-medium hover:border-cyan-500";
  return (
    <div className="pointer-events-none absolute start-[4.75rem] end-3 top-14 z-20 flex flex-col items-center gap-1.5 md:start-1/2 md:end-auto md:top-[4.25rem] md:w-[26rem] md:-translate-x-1/2 md:rtl:translate-x-1/2 md:[html[data-building-selected]_&]:start-auto md:[html[data-building-selected]_&]:end-4 md:[html[data-building-selected]_&]:top-[7.5rem] md:[html[data-building-selected]_&]:translate-x-0 [html[data-welcome-open]_&]:hidden [html[data-sidebar-open]_&]:max-md:hidden">
      <form role="search" onSubmit={(e) => { e.preventDefault(); ask(q); }} className="pointer-events-auto flex w-full items-center gap-1 rounded-full border border-[#0f2742]/10 bg-white/95 p-1 ps-4 shadow-lg backdrop-blur">
        <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
          aria-label={t("Ask about a building or area")} placeholder={t("Ask about a building or area")} maxLength={200} enterKeyHint="search"
          className="min-h-9 min-w-0 flex-1 bg-transparent text-base text-[#0f2742] outline-none placeholder:text-[#0f2742]/50 md:text-sm" />
        <button type="submit" disabled={busy || q.trim().length < 2} className="min-h-9 shrink-0 rounded-full bg-[#0f2742] px-3.5 text-[13px] font-semibold text-white disabled:opacity-40">{busy ? "…" : t("Ask")}</button>
      </form>

      {focus && !q && !result && (
        <div className="pointer-events-auto flex w-full flex-wrap justify-center gap-1.5 text-[#0f2742]">
          {EXAMPLES.map((x) => <button key={x} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => ask(x)} className={`${chip} shadow`}>{x}</button>)}
        </div>
      )}

      {status}

      {shown && (
        <section aria-live="polite" aria-label={t("Answer")} className="pointer-events-auto max-h-[36dvh] w-full overflow-y-auto max-md:fixed max-md:inset-x-2 max-md:bottom-32 max-md:max-h-[30dvh] max-md:w-auto max-md:[html[data-building-selected]_&]:static max-md:[html[data-building-selected]_&]:w-full rounded-2xl border border-white/70 bg-white/95 p-3 text-[13px] text-[#0f2742] shadow-xl backdrop-blur-xl">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 font-medium leading-snug">{shown.error ?? a?.text}</p>
            <button type="button" onClick={() => setResult(null)} aria-label={t("Close")} className="grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-black/5">✕</button>
          </div>
          {a?.rows && (
            <dl className="mt-2 space-y-0.5">
              {a.rows.map((r) => <div key={r.label} className="flex justify-between gap-3"><dt className="text-[#0f2742]/70">{r.label}</dt><dd className="font-semibold tabular-nums">{r.value}</dd></div>)}
            </dl>
          )}
          {shown.choices && (
            <ul className="mt-2 space-y-1">
              {shown.choices.map((c) => (
                <li key={c.slug}><button type="button" onClick={() => ask(c.name)} className="w-full rounded-lg border border-[#0f2742]/10 px-2.5 py-1.5 text-start hover:border-cyan-500"><span className="font-semibold">{c.name}</span>{c.community ? <span className="text-[#0f2742]/65"> · {c.community}</span> : null}</button></li>
              ))}
            </ul>
          )}
          {a && a.sources.length > 0 && <p className="mt-2 text-[11px] leading-snug text-[#0f2742]/65">{t("Source")}: {a.sources.join(" · ")}</p>}
          {a?.estimate && <p className="mt-1 text-[11px] leading-snug text-[#0f2742]/65">{t(DISCLAIMER)}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {shown.move && shown.move.type !== "back" && shown.move.type !== "compare" && <button type="button" onClick={() => { window.history.back(); setResult(null); }} className={chip}>{t("Undo")}</button>}
            {a?.links.map((l) => l.external
              ? <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className={chip}>{l.label}</a>
              : <Link key={l.href} href={l.href} className={chip}>{l.label}</Link>)}
            {a?.chips.slice(0, 3).map((x) => <button key={x} type="button" onClick={() => ask(x)} className={chip}>{x}</button>)}
          </div>
        </section>
      )}
    </div>
  );
}

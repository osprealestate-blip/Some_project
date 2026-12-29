"use client";

import { useEffect, useState } from "react";
import { useT } from "./LangProvider";
import { tLegend, tList } from "@/lib/i18n";
import type { Currency } from "@/config/currency";
import { day } from "@/lib/format";
import {
  DEFAULT_SETTINGS, METRICS, METRIC_IDS, PALETTES, PALETTE_IDS, type LegendItem, type MapSettings, type MetricId, type ScaleMode,
} from "@/lib/mapMetrics";
import { DISCLAIMER } from "@/lib/sources";
import type { Overlays } from "@/lib/transitLayers";
import { DEFAULT_THEME, THEMES, THEME_IDS, type ThemeId } from "@/lib/mapThemes";

type Props = {
  compact: boolean;
  /** The map page has its own colour-by bar, so the legend does not repeat it. */
  pillBar?: boolean;
  settings: MapSettings;
  theme: ThemeId;
  currency: Currency;
  legend: LegendItem[];
  hidden: number[];
  periodEnd: string | null;
  /** Buildings matched to DLD records (the homepage count); the legend rows add up to the ones drawn. */
  listed?: number | null;
  onSettings: (s: MapSettings) => void;
  onTheme: (t: ThemeId) => void;
  overlays: Overlays;
  onOverlay: (key: keyof Overlays, on: boolean) => void;
  onToggleClass: (cls: number) => void;
};

const SCALES: { id: ScaleMode; label: string; hint: string }[] = [
  { id: "recommended", label: "Dubai bands", hint: "Fixed ranges, same meaning in every area" },
  { id: "quantile", label: "Equal groups", hint: "Same number of buildings in each colour" },
  { id: "custom", label: "My range", hint: "Pick the low and high value" },
];

const gradient = (colors: readonly string[]) => `linear-gradient(90deg, ${colors.join(", ")})`;

/** Legend and map settings: what colours the buildings, the colour scale, and the basemap theme. */
export default function MapControls(p: Props) {
  const t = useT();
  const { settings: s, currency } = p;
  const def = METRICS[s.metric];
  const [open, setOpen] = useState(false); // folded everywhere by default: on the main map the colour bar is the control, on the small building-page map the legend must not cover the map; one tap opens it
  const [tuning, setTuning] = useState(false);

  // Start folded on phones so the map stays visible.
  useEffect(() => {
    if (window.matchMedia("(max-width: 639px)").matches) setOpen(false);
  }, []);

  const toDisplay = (v: number | null) => (v == null ? "" : String(Math.round(def.toDisplay(v, currency) * 100) / 100));
  const setMetric = (metric: MetricId) =>
    p.onSettings({ ...s, metric, palette: METRICS[metric].palette, min: null, max: null, mode: s.mode === "custom" ? "recommended" : s.mode });
  const setMode = (mode: ScaleMode) => {
    if (mode === "custom" && (s.min == null || s.max == null)) {
      const b = def.breaks;
      p.onSettings({ ...s, mode, min: b[0], max: b[b.length - 1] });
    } else p.onSettings({ ...s, mode });
  };
  const setBound = (key: "min" | "max", text: string) => {
    const n = Number(text.replace(/,/g, ""));
    if (text.trim() === "" || !Number.isFinite(n)) return;
    p.onSettings({ ...s, mode: "custom", [key]: def.fromDisplay(n, currency) });
  };

  const metricSelect = p.pillBar ? (
    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--fg)]">{t(def.label)}</span>
  ) : (
    <label className="flex min-w-0 flex-1 items-center gap-2">
      <span className="shrink-0 text-[var(--muted)]">{t("Colour by")}</span>
      <select
        value={s.metric}
        onChange={(e) => setMetric(e.target.value as MetricId)}
        className="min-w-0 flex-1 rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-1 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
      >
        {METRIC_IDS.map((id) => <option key={id} value={id}>{t(METRICS[id].label)}</option>)}
      </select>
    </label>
  );

  if (!open) {
    return (
      <button
        type="button"
        data-map-legend-chip
        onClick={() => setOpen(true)}
        className={`absolute start-2 z-10 flex items-center gap-2 rounded-full glass px-4 text-xs ${p.compact ? "bottom-2 min-h-11" : "bottom-[8.25rem] min-h-11 sm:bottom-auto sm:start-auto sm:end-2 sm:top-2"}`}
        aria-expanded="false"
      >
        <span className="inline-block h-2.5 w-12 rounded-full" style={{ background: gradient(p.legend.filter((l) => l.cls >= 0).map((l) => l.color)) }} />
        <span className="font-medium">{t(def.label)}</span>
        <span aria-hidden className="inline-block sm:rotate-180">▴</span>
      </button>
    );
  }

  return (
    <div data-map-legend className={`absolute start-2 z-10 max-md:z-30 glass flex flex-col overflow-hidden rounded-[22px] text-xs ${p.compact ? "bottom-2 max-h-[85%] w-[min(220px,calc(100%-1rem))]" : "bottom-[8.25rem] max-h-[calc(100%-11rem)] w-[min(300px,calc(100%-1rem))] sm:bottom-auto sm:start-auto sm:end-2 sm:top-2 sm:max-h-[calc(100%-9rem)]"}`}>
      <div className="flex items-center gap-1.5 border-b border-[var(--border)] px-2.5 py-2">
        {metricSelect}
        {!p.compact && (
          <button
            type="button"
            onClick={() => setTuning((t) => !t)}
            aria-expanded={tuning}
            title={t("Colours, scale and map theme")}
            className={`rounded border px-1.5 py-1 ${tuning ? "border-[var(--accent)] text-[var(--accent)]" : "border-[var(--border)]"}`}
          >
            <span aria-hidden>⚙</span><span className="sr-only">{t("Map settings")}</span>
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} title={t("Hide legend")} className="rounded border border-[var(--border)] px-1.5 py-1" aria-expanded="true">
          <span aria-hidden className="inline-block sm:rotate-180">▾</span><span className="sr-only">{t("Hide legend")}</span>
        </button>
      </div>

      <div className="overflow-y-auto px-2.5 py-2">
        <div className="mb-1 font-medium">{t(def.title)}</div>
        {(() => {
          const drawn = p.legend.reduce((n, l) => n + l.count, 0);
          const rest = p.listed != null ? p.listed - drawn : 0;
          return (
            <p className="mb-1 text-[11px] text-[var(--muted)]">
              {rest > 0
                ? t("{m} of {n} buildings are drawn here; {r} are listed but not placed yet.", { m: drawn.toLocaleString("en-US"), n: p.listed!.toLocaleString("en-US"), r: rest.toLocaleString("en-US") })
                : t("{m} buildings are drawn here.", { m: drawn.toLocaleString("en-US") })}
            </p>
          );
        })()}
        <ul className="space-y-0.5" aria-label={t("Legend: click a row to show or hide those buildings")}>
          {p.legend.map((l) => {
            const off = p.hidden.includes(l.cls);
            return (
              <li key={l.cls}>
                <button
                  type="button"
                  onClick={() => p.onToggleClass(l.cls)}
                  aria-pressed={!off}
                  className={`flex w-full items-center gap-2 rounded px-1 py-0.5 text-start hover:bg-[var(--grid)] ${off ? "opacity-40" : ""}`}
                >
                  <span className="inline-block h-3 w-3 shrink-0 rounded-sm ring-1 ring-black/10" style={{ background: l.color }} />
                  <span className={`flex-1 tabular-nums ${off ? "line-through" : ""}`}>{tLegend(t, l.label)}</span>
                  <span className="tabular-nums text-[var(--muted)]">{l.count}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-1.5 text-[11px] leading-snug text-[var(--muted)]">
          {t("Click a row to hide or show it. Grey: too few deals for a figure.")}{" "}{t("The rows add up to the buildings drawn on this map. Buildings without a position are listed on their pages only.")}{" "}
          {t("Source")}: {tList(t, def.source)}{p.periodEnd ? `, ${t("data to {date}", { date: day(p.periodEnd) })}` : ""}.
          {def.estimate && <> <strong className="font-medium">{t(DISCLAIMER)}</strong></>}
        </p>

        {tuning && !p.compact && (
          <div className="mt-3 space-y-3 border-t border-[var(--border)] pt-3">
            <fieldset>
              <legend className="mb-1 font-medium">{t("Colours")}</legend>
              <div className="grid grid-cols-3 gap-1.5">
                {PALETTE_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => p.onSettings({ ...s, palette: id })}
                    aria-pressed={s.palette === id}
                    title={t(PALETTES[id].label)}
                    className={`rounded border p-1 ${s.palette === id ? "border-[var(--accent)] ring-1 ring-[var(--accent)]" : "border-[var(--border)]"}`}
                  >
                    <span className="block h-3 rounded-sm" style={{ background: gradient(PALETTES[id].colors) }} />
                    <span className="sr-only">{t(PALETTES[id].label)}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-1 font-medium">{t("Scale")}</legend>
              <div className="space-y-1">
                {SCALES.map((sc) => (
                  <label key={sc.id} className="flex cursor-pointer items-start gap-2">
                    <input type="radio" name="dpi-scale" checked={s.mode === sc.id} onChange={() => setMode(sc.id)} className="mt-0.5" />
                    <span><span className="font-medium">{t(sc.label)}</span> <span className="text-[var(--muted)]">{t(sc.hint)}</span></span>
                  </label>
                ))}
              </div>
              {s.mode === "custom" && (
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    key={`min-${s.metric}-${currency}`}
                    type="number" inputMode="decimal" aria-label={t("Low value")} defaultValue={toDisplay(s.min)}
                    onBlur={(e) => setBound("min", e.target.value)} onKeyDown={(e) => e.key === "Enter" && setBound("min", (e.target as HTMLInputElement).value)}
                    className="w-20 rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-1 tabular-nums"
                  />
                  <span>{t("to")}</span>
                  <input
                    key={`max-${s.metric}-${currency}`}
                    type="number" inputMode="decimal" aria-label={t("High value")} defaultValue={toDisplay(s.max)}
                    onBlur={(e) => setBound("max", e.target.value)} onKeyDown={(e) => e.key === "Enter" && setBound("max", (e.target as HTMLInputElement).value)}
                    className="w-20 rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-1 tabular-nums"
                  />
                  <span className="text-[var(--muted)]">{t(def.unit(currency))}</span>
                </div>
              )}
            </fieldset>

            <fieldset>
              <legend className="mb-1 font-medium">{t("Map layers")}</legend>
              <div className="flex flex-wrap gap-1.5">
                {([["landmarks", "Landmarks"], ["metro", "Metro and tram"], ["roads", "Major highways"]] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => p.onOverlay(key, !p.overlays[key])}
                    aria-pressed={p.overlays[key]}
                    className={`rounded-full border px-3 py-1 text-xs ${p.overlays[key] ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border)]"}`}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-[var(--muted)]">{t("Lines and stations as mapped in OpenStreetMap.")}</p>
              <p className="text-[11px] text-[var(--muted)]">{t("Landmarks: names of malls, hotels, arenas, parks and sights from OpenStreetMap. Zoom in for more.")}</p>
            </fieldset>

            <fieldset>
              <legend className="mb-1 font-medium">{t("Map theme")}</legend>
              <div className="grid grid-cols-3 gap-1.5">
                {THEME_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => p.onTheme(id)}
                    aria-pressed={p.theme === id}
                    className={`flex flex-col items-center gap-1 rounded border p-1 ${p.theme === id ? "border-[var(--accent)] ring-1 ring-[var(--accent)]" : "border-[var(--border)]"}`}
                  >
                    <span className="block h-6 w-full rounded-sm ring-1 ring-black/10" style={{ background: `linear-gradient(135deg, ${THEMES[id].baseBuilding} 0 50%, ${THEMES[id].swatchLand ?? (THEMES[id].dark ? "#14171b" : "#f4f2ee")} 50% 100%)` }} />
                    <span className="text-[11px]">{t(THEMES[id].label)}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <button
              type="button"
              onClick={() => { p.onSettings(DEFAULT_SETTINGS); p.onTheme(DEFAULT_THEME); p.onOverlay("metro", false); p.onOverlay("roads", false); p.onOverlay("landmarks", true); }}
              className="link text-[11px]"
            >
              {t("Reset to defaults")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

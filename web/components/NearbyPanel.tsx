"use client";
import { useT } from "./LangProvider";
import { lifeScore } from "@/lib/lifeScore";
import { dedupePlaces } from "@/lib/dedupePlaces";
import { isUsablePlace } from "@/lib/placeNames";
import { metres } from "@/lib/format";
import type { Place } from "@/lib/queries";
import { POI_SOURCE } from "@/lib/sources";

const GROUP_ORDER: [string, string][] = [
  ["transit", "Getting around"],
  ["school", "Schools"],
  ["health", "Health"],
  ["daily_needs", "Daily needs"],
  ["lifestyle", "Lifestyle"],
];

export default function NearbyPanel({ places, placed }: { places: Place[]; placed: boolean }) {
  const t = useT();
  if (!placed) {
    return <p className="text-sm text-[var(--muted)]">{t("This building is not on the map yet, so nearby places can't be shown.")}</p>;
  }
  if (places.length === 0) {
    return <p className="text-sm text-[var(--muted)]">{t("No places loaded within 2 km yet.")}</p>;
  }
  const ls = lifeScore(places.filter(isUsablePlace));
  const sources = [...new Set(places.map((p) => `${POI_SOURCE[p.source] ?? p.source} (${p.source_date})`))];
  return (
    <div>
      <div className="rounded-[28px] border border-[#7dd3fc] bg-gradient-to-br from-[#e0f2fe] via-[#f0f9ff] to-[#ecfeff] p-5 text-[#0f2742]">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <div className="text-5xl font-semibold tabular-nums">{ls.score}<span className="text-xl text-[#5b6b80]">/100</span></div>
          <div className="text-sm font-semibold">{t("Life Score out of 100 (basic)")}</div>
        </div>
        <p className="mt-1 text-sm text-[#475569]">{t("How much daily life is within walking distance. Each group earns full points within 400 m, falling to none at 2 km.")}</p>
        <ul className="mt-3 space-y-2.5 text-sm">
          {ls.groups.map((g) => (
            <li key={g.id}>
              <div className="flex justify-between gap-2">
                <span className="font-medium">{t(g.label)}</span>
                <span className="tabular-nums text-[#475569]">
                  {g.nearest ? `${metres(g.nearest.distance_m)} · ${Math.round(g.points)}/${g.weight}` : `${t("none within 2 km")} · 0/${g.weight}`}
                </span>
              </div>
              <div role="img" aria-label={`${Math.round(g.points)} / ${g.weight}`} className="mt-1 h-2 overflow-hidden rounded-full bg-white/80">
                <div className="h-full rounded-full bg-gradient-to-r from-[var(--brand-blue)] to-[var(--brand-teal)]" style={{ width: `${Math.round((g.points / g.weight) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-[#475569]">{t("Formula: the six weights add to 100 (metro or tram 25, supermarket 20, school 15, health 15, park or beach 15, leisure 10). Community benchmark: not available yet, so no comparison is claimed.")}</p>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
        {GROUP_ORDER.map(([cat, label]) => {
          const list = dedupePlaces(places.filter((p) => p.category === cat && isUsablePlace(p))).slice(0, 6);
          if (!list.length) return null;
          return (
            <div key={cat}>
              <h4 className="text-sm font-medium">{t(label)}</h4>
              <ul className="mt-1 text-sm">
                {list.map((p, i) => (
                  <li key={`${p.name}-${i}`} className="flex justify-between gap-2 py-0.5">
                    <span className="truncate">
                      {p.name}
                      {p.attributes?.rating ? <span className="text-[var(--muted)]"> · KHDA {p.attributes.rating}</span> : null}
                      {p.attributes?.curriculum ? <span className="text-[var(--muted)]"> · {p.attributes.curriculum}</span> : null}
                    </span>
                    <span className="shrink-0 text-[var(--muted)] tabular-nums">
                      {p.attributes?.approx_location ? "≈ " : ""}{metres(p.distance_m)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-[var(--muted)]">
        {t("Straight-line distances; ≈ marks a place whose official position is rounded to about 1 km. Score: each group earns full points within 400 m, falling to none at 2 km.")} {t("Places")}: {sources.join("; ")}.
      </p>
    </div>
  );
}

"use client";

import { LIKELY_OFFPLAN, LIKELY_OFFPLAN_HINT, POSITION_UNKNOWN, POSITION_UNKNOWN_HINT } from "@/lib/placementFlag";
import { useT } from "./LangProvider";

/** Small muted chips next to a building name in lists and search: only for buildings with no map position. */
export default function PlacementFlags({ likelyOffPlan }: { likelyOffPlan: boolean }) {
  const t = useT();
  const chip = "ms-2 inline-block whitespace-nowrap rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] font-normal leading-tight text-[var(--muted)]";
  return (
    <>
      {likelyOffPlan && <span className={chip} title={t(LIKELY_OFFPLAN_HINT)}>{t(LIKELY_OFFPLAN)}</span>}
      <span className={chip} title={t(POSITION_UNKNOWN_HINT)}>{t(POSITION_UNKNOWN)}</span>
    </>
  );
}

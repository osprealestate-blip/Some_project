/** The one gross-yield figure for a building, used by the building page, the map card, Compare and Before you sign.
 *  Median across the per-bedroom gross yields (average of the two middle values). Shown only when the building has a
 *  rent figure at all, so a page never shows a yield next to "no rent". */
import type { Summary } from "./queries";
import { median } from "./stats";

export const YIELD_BEDROOM_NOTE = "Median across bedroom types";

export function buildingGrossYield(summaries: Summary[]): number | null {
  const all = summaries.find((s) => s.rooms === -1);
  if (all?.rent_median_12m == null) return null;
  return median(summaries.filter((s) => s.rooms >= 0 && s.gross_yield != null).map((s) => s.gross_yield!));
}

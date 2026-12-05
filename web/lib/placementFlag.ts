/** Honest flags for buildings that have a page but no map position.
 *  "Position unknown" is a fact: the building has no coordinates in our data.
 *  "Likely off-plan" is an estimate: it only applies to a building with no position, and only when DLD marks its recent
 *  sales as off-plan (all of them on the building page, over half in lists). It is never shown for a placed building,
 *  which has its own "Off-plan" badge. */
export type PlacementFlags = { positionUnknown: boolean; likelyOffPlan: boolean };

export function placementFlags(b: { placed: boolean; offPlan: boolean }): PlacementFlags {
  return { positionUnknown: !b.placed, likelyOffPlan: !b.placed && b.offPlan };
}

export const POSITION_UNKNOWN = "Position unknown";
export const POSITION_UNKNOWN_HINT = "We have no confirmed map position for this building, so it is not on the map.";
export const LIKELY_OFFPLAN = "Likely off-plan";
export const LIKELY_OFFPLAN_HINT = "Estimate: DLD records its recent sales as off-plan, so the building may not be finished. Not a confirmed status.";

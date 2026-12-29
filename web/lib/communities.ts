/** Launch communities, matched to the official Dubai Municipality community polygons in
 *  public/data/dubai_communities.geojson by their community number (`code`). The official name is the
 *  statistical community, which differs from the name people use (Marsa Dubai is Dubai Marina). */
export type LaunchCommunity = { code: string; label: string; officialName: string; master: string; scope?: string };

export const LAUNCH_COMMUNITIES: readonly LaunchCommunity[] = [
  {
    code: "392",
    label: "Dubai Marina",
    officialName: "Marsa Dubai",
    master: "Dubai Marina",
    scope: "Area figures cover all of Marsa Dubai: the Marina towers plus JBR, Bluewaters and Dubai Harbour, where new " +
      "waterfront towers sell higher. Each building page shows that tower alone.",
  },
  { code: "681", label: "JVC", officialName: "Al Barsha South Fourth", master: "Jumeirah Village Circle (JVC)" },
  { code: "346", label: "Business Bay", officialName: "Business Bay", master: "Business Bay" },
] as const;

export const LAUNCH_CODES: readonly string[] = LAUNCH_COMMUNITIES.map((c) => c.code);

export function launchCommunity(code: string | null | undefined): LaunchCommunity | undefined {
  return LAUNCH_COMMUNITIES.find((c) => c.code === String(code ?? "").trim());
}

/** The name a building's comparison figures are for. Marina buildings are compared with the whole official area
 *  (Marsa Dubai: Marina plus JBR, Bluewaters and Harbour), so the verdict says so rather than "Dubai Marina". Numbers unchanged. */
export function benchmarkAreaName(community: string, dmCode: string | null | undefined): string {
  const lc = launchCommunity(dmCode);
  return lc?.scope ? `${lc.officialName} area` : community;
}

export function isLaunchCommunity(code: string | number | null | undefined): boolean {
  if (code === null || code === undefined) return false;
  return LAUNCH_CODES.includes(String(code).trim());
}

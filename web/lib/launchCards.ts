/** The three launch-area cards on the home, Buy and Invest pages. They show the same figures as the Communities pages
 *  (the community people know, e.g. Dubai Marina), so one name never carries two different numbers. Where a community has
 *  no figures the official area's are shown, and the card says which it is. */
import { LAUNCH_COMMUNITIES } from "./communities";
import { masterSlug } from "./masterCommunities";
import { masterFigures } from "./masterQueries";
import { launchCommunities, type CommunitySummary } from "./queries";

export type LaunchCard = {
  code: string; label: string; subtitle: string; href: string;
  summary: CommunitySummary | null; buildings: number | null;
};

export async function launchCards(): Promise<LaunchCard[]> {
  const areas = new Map((await launchCommunities()).map((c) => [c.dm_code, c]));
  return Promise.all(LAUNCH_COMMUNITIES.map(async (c) => {
    const m = await masterFigures(c.master);
    if (m?.summary.sale_median_psf_12m != null) {
      return { code: c.code, label: c.label, subtitle: `${c.label} community`, href: `/community/${masterSlug(c.master)}`, summary: m.summary, buildings: m.buildings };
    }
    const a = areas.get(c.code);
    return { code: c.code, label: c.label, subtitle: `${c.officialName} official area`, href: `/community/${c.code}`, summary: a?.summary ?? null, buildings: a?.buildings ?? null };
  }));
}

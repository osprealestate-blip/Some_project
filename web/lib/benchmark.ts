/** What a building is compared with: the community people know it by (Dubai Marina), not the wider official area
 *  (Marsa Dubai). Falls back to the official area where the community has too few sales for a median. */
import { benchmarkAreaName } from "./communities";
import { masterFigures } from "./masterQueries";
import type { Building, CommunitySummary } from "./queries";
import { MIN_SALES_FOR_CHANGE } from "./stats";

export type Benchmark = { name: string; psf: number | null; yield: number | null };

export async function buildingBenchmark(b: Building, areaRows: CommunitySummary[]): Promise<Benchmark> {
  if (b.master_community) {
    const m = await masterFigures(b.master_community);
    if (m && m.summary.sale_median_psf_12m != null && m.summary.sale_count_12m >= MIN_SALES_FOR_CHANGE) {
      return { name: b.master_community, psf: m.summary.sale_median_psf_12m, yield: m.yield };
    }
  }
  const area = areaRows.find((r) => r.rooms === -1);
  return { name: benchmarkAreaName(b.community, b.dm_code), psf: area?.sale_median_psf_12m ?? null, yield: area?.gross_yield ?? null };
}

/** The "before you sign" block: five answers about one building in one place. It only arranges figures we already hold
 *  (DLD 12-month medians, the filed service charge) and says "Not available" where we hold nothing. No score, no forecast. */
import { DEFAULT_COST_CONFIG } from "@/config/costs";
import { calculateMonthlyCosts } from "./costs";
import { dataConfidence, type Confidence } from "./confidence";
import { rentTier, yieldAllowed, type RentTier } from "./rentTier";
import type { ServiceCharge } from "./serviceCharge";
import type { Summary } from "./queries";
import { median } from "./stats";
import type { Verdict } from "./verdict";

const MIN_SALES = 3;
const MIN_RENTS = 3;

export type RentLine = { rooms: number; annualRent: number; contracts: number };

export type BeforeYouSign = {
  serviceCharge: {
    kind: ServiceCharge["kind"];
    /** True only for the building's own filed figure. */
    filed: boolean;
    psf: number;
    year: number | null;
    /** The owners association behind a filed figure. */
    association: string | null;
  };
  rents: { lines: RentLine[]; tier: RentTier };
  netYield: {
    /** Median across bedroom types of (rent - empty time - service charge - upkeep) / price. Before any mortgage. Null when not computable. */
    net: number | null;
    gross: number | null;
    /** The service charge used was not this building's filed figure. */
    assumedServiceCharge: boolean;
    reason: string | null;
  };
  verdict: Verdict | null;
  confidence: Confidence;
};

export type BeforeYouSignInput = {
  summaries: Summary[];
  serviceCharge: ServiceCharge;
  associationName: string | null;
  verdict: Verdict | null;
  /** Same gross yield the rest of the page shows. */
  grossYield: number | null;
  rentLevel: "building" | "project" | "estimated" | null;
  communityRent: number | null;
  offPlan: boolean;
  sales12m: number | null | undefined;
};

export function beforeYouSign(i: BeforeYouSignInput): BeforeYouSign {
  const tier = rentTier({ rentLevel: i.rentLevel, rentCount: i.summaries.find((s) => s.rooms === -1)?.rent_count_12m, communityRent: i.communityRent, offPlan: i.offPlan });
  const types = i.summaries.filter((s) => s.rooms >= 0);

  const lines: RentLine[] = yieldAllowed(tier)
    ? types.filter((s) => s.rent_median_12m != null && s.rent_count_12m >= MIN_RENTS)
        .map((s) => ({ rooms: s.rooms, annualRent: s.rent_median_12m!, contracts: s.rent_count_12m }))
    : [];

  const nets: number[] = [];
  if (yieldAllowed(tier)) {
    for (const s of types) {
      if (s.sale_count_12m < MIN_SALES || s.sale_median_price_12m == null || s.sale_median_size_12m == null || s.rent_median_12m == null || s.rent_count_12m < MIN_RENTS) continue;
      const c = calculateMonthlyCosts({
        purchasePrice: s.sale_median_price_12m, sizeSqft: s.sale_median_size_12m, annualRent: s.rent_median_12m,
        serviceChargePsf: i.serviceCharge.psf, maintenancePsf: DEFAULT_COST_CONFIG.maintenancePsf, vacancyPct: DEFAULT_COST_CONFIG.vacancyPct,
      });
      if (c.isValid && c.netYieldAllCosts != null) nets.push(c.netYieldAllCosts);
    }
  }
  const net = median(nets);
  const reason = net != null ? null : i.offPlan ? "Off-plan: no rents yet." : !yieldAllowed(tier) ? "Not enough rent contracts for this building." : "Not enough sales with rent and size for the same bedroom type.";

  const sc = i.serviceCharge;
  return {
    serviceCharge: { kind: sc.kind, filed: sc.kind === "building", psf: sc.psf, year: sc.year, association: sc.kind === "building" ? i.associationName : null },
    rents: { lines, tier },
    netYield: { net, gross: net != null ? i.grossYield : null, assumedServiceCharge: sc.kind !== "building", reason },
    verdict: i.verdict,
    confidence: dataConfidence(i.sales12m),
  };
}

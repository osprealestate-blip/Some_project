/** A plain note for a gross yield that is unusually high or rests on few sales or rents. It describes the figure; it is not
 *  a verdict and changes no number. High = 12% or more. With few sales (under 15) or few rent contracts (under 5) the
 *  line starts at 10%, because small samples swing a yield a lot. */
import { GOOD_COMPS } from "@/lib/fairPrice";

export const HIGH_YIELD = 0.12;
export const HIGH_YIELD_SMALL_SAMPLE = 0.1;
export const FEW_RENTS = 5;

export type YieldCautionInput = { yield: number | null; sales: number; rents: number };

export function yieldCaution(i: YieldCautionInput): string | null {
  if (i.yield == null) return null;
  const few = i.sales < GOOD_COMPS || i.rents < FEW_RENTS;
  if (i.yield >= HIGH_YIELD || (few && i.yield >= HIGH_YIELD_SMALL_SAMPLE)) {
    return few
      ? "Unusually high yield, based on few sales or rents. Check before relying on it."
      : "Unusually high yield. Check the sales and rents behind it before relying on it.";
  }
  return null;
}

/** A plain note for a price per sq ft far above what most of Dubai shows. It describes the figure and changes none:
 *  a few large or unusual units can pull a building's median up. Line = AED 8,000 per sq ft (the figure is in AED). */
export const HIGH_PSF = 8000;
export function psfCaution(psf: number | null | undefined): string | null {
  if (psf == null || psf < HIGH_PSF) return null;
  return "Very high price per sq ft for Dubai. Check the sales behind it (unit sizes and types) before comparing it with other buildings.";
}

/** Whole communities usually sit well under 10% gross, so from there an area yield gets a note (a building needs 12%). */
export const HIGH_AREA_YIELD = 0.1;
export function areaYieldCaution(y: number | null | undefined): string | null {
  return y != null && y >= HIGH_AREA_YIELD ? "Unusually high for a whole area. Check before relying on it." : null;
}

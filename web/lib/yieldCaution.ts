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

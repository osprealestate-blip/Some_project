import Link from "next/link";
import SourceNote from "@/components/SourceNote";
import type { Currency } from "@/config/currency";
import { DEFAULT_COST_CONFIG } from "@/config/costs";
import type { BeforeYouSign as Block } from "@/lib/beforeYouSign";
import { formatAedWithConverted, pct, roomsLabel } from "@/lib/format";
import { YIELD_BEDROOM_NOTE } from "@/lib/grossYield";
import { SOURCES } from "@/lib/sources";

const NA = "Not available";
const TONE = { good: "var(--good)", limited: "var(--warn)", low: "var(--muted)" } as const;

function Row({ label, children, na = false }: { label: string; children: React.ReactNode; na?: boolean }) {
  return (
    <div className="py-2.5">
      <dt className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">{label}</dt>
      <dd className={`mt-0.5 text-sm ${na ? "text-[var(--muted)]" : ""}`}>{children}</dd>
    </div>
  );
}

/** One block on every building page: service charge, rent, net yield, price check and how sure we are. Missing means "Not available". */
export default function BeforeYouSign({ data, periodEnd, currency, slug }: { data: Block; periodEnd: string | null; currency: Currency; slug: string }) {
  const { serviceCharge: sc, rents, netYield, verdict, confidence, rentConfidence } = data;
  const money = (n: number) => formatAedWithConverted(n, currency);
  return (
    <section aria-labelledby="before-you-sign" className="mt-4 rounded-[28px] border border-[#7dd3fc] bg-gradient-to-br from-[#e0f2fe] via-[#f0f9ff] to-[#ecfeff] p-5 text-[#0f2742] shadow-[inset_0_1px_0_#fff,0_14px_36px_rgb(14_116_144/0.14)]">
      <h2 id="before-you-sign" className="text-base font-semibold">Before you sign</h2>
      <p className="text-xs text-[var(--muted)]">What this building's own records say, in one place.</p>
      <dl className="mt-2 divide-y divide-[var(--border)]">
        <Row label="Service charge" na={!sc.filed}>
          {sc.filed ? (
            <>
              <span className="font-semibold tabular-nums">AED {sc.psf.toFixed(2)} per sq ft a year</span>, {sc.year} approved budget{sc.association ? ` (${sc.association})` : ""}.
              <span className="block text-xs text-[var(--muted)]">A budget per sq ft, not your bill: multiply by your flat's size. Your unit's actual statement can differ.</span>
            </>
          ) : (
            <>
              {NA}. We hold no filed figure for this building.
              <span className="block text-xs">Figures below use an assumed AED {sc.psf} per sq ft a year{sc.kind === "community" ? " (median of filed buildings in this area)" : ""}. Ask the seller for the latest statement.</span>
            </>
          )}
        </Row>
        <Row label="Real median rent" na={rents.lines.length === 0}>
          {rents.lines.length === 0 ? (
            <>{NA}. {rents.tier.line}</>
          ) : (
            <>
              <ul className="space-y-0.5 tabular-nums">
                {rents.lines.map((r) => <li key={r.rooms}>{roomsLabel(r.rooms)}: <strong className="font-semibold">{money(r.annualRent)}</strong> a year <span className="text-xs text-[var(--muted)]">({r.contracts} contracts)</span></li>)}
              </ul>
              <span className="block text-xs text-[var(--muted)]">{rents.tier.label}. {rents.tier.line}</span>
            </>
          )}
        </Row>
        <Row label="Net yield after costs" na={netYield.net == null}>
          {netYield.net == null ? (
            <>{NA}. {netYield.reason}</>
          ) : (
            <>
              <span className="font-semibold tabular-nums">{pct(netYield.net)}</span>{netYield.gross != null && <span className="text-[var(--muted)]"> (gross {pct(netYield.gross)} before costs)</span>}
              <span className="block text-xs text-[var(--muted)]">
                Rent less service charge{netYield.assumedServiceCharge ? " (assumed)" : ""}, upkeep (AED {DEFAULT_COST_CONFIG.maintenancePsf} per sq ft) and {DEFAULT_COST_CONFIG.vacancyPct}% empty time, over the typical price. {YIELD_BEDROOM_NOTE}. Before any mortgage.
              </span>
            </>
          )}
        </Row>
        <Row label="Price check" na={!verdict}>
          {verdict ? verdict.text : NA}
          <span className="block text-xs text-[var(--muted)]">Compared with this building's own recent sales. <Link className="link" href={`/tools/fair-price?building=${slug}`}>Check an asking price</Link>. Not a valuation.</span>
        </Row>
        <Row label="How much data stands behind this">
          <ul className="space-y-0.5">
            {([["Sales (price check)", confidence], ["Rents (rent and yield)", rentConfidence]] as const).map(([what, c]) => (
              <li key={what}>
                <span className="text-[var(--muted)]">{what}:</span>{" "}
                <span className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: TONE[c.level] }} /><strong className="font-semibold">{c.label}</strong></span>, {c.detail}.
              </li>
            ))}
          </ul>
          <span className="block text-xs text-[var(--muted)]">Strong, Limited and Low count records. They do not judge the building. The two lines can differ, because rents and sales are counted separately.</span>
        </Row>
      </dl>
      <SourceNote source={sc.filed ? `${SOURCES.dldSales}; ${SOURCES.dldRents}; ${SOURCES.dldServiceCharges}` : `${SOURCES.dldSales}; ${SOURCES.dldRents}`} date={periodEnd} estimate>
        Apartments only, 12-month medians.
      </SourceNote>
    </section>
  );
}

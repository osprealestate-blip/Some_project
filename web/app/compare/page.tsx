import Link from "next/link";
import ComparePicker from "@/components/ComparePicker";
import CompareTable from "@/components/CompareTable";
import NoData from "@/components/NoData";
import SourceNote from "@/components/SourceNote";
import { getConversionNote } from "@/config/currency";
import { figuresFor, latestPeriod, parseIds } from "@/lib/compare";
import { getServerCurrency } from "@/lib/currency";
import { hasDatabase } from "@/lib/db";
import { buildingSummariesBySlug } from "@/lib/queries";
import { SOURCES } from "@/lib/sources";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata({ title: 'Compare buildings', description: 'Up to four Dubai buildings side by side, from DLD data.', path: '/compare', noindex: true });

export default async function Page({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  const sp = await searchParams;
  const slugs = parseIds(sp.ids);
  if (!hasDatabase()) {
    return <main className="mx-auto max-w-5xl p-4 sm:p-6"><h1 className="text-2xl font-semibold">Compare buildings</h1><div className="mt-4"><NoData /></div></main>;
  }
  const currency = await getServerCurrency();
  const items = slugs.length ? await buildingSummariesBySlug(slugs) : [];
  const figures = items.map(figuresFor);
  const missing = slugs.filter((s) => !items.some((i) => i.building.slug === s));
  const note = getConversionNote(currency);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-semibold">Compare buildings</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
        Put up to four buildings side by side. The figures are shown as they are, with no ranking: a higher or lower number is not better or worse by itself.
      </p>

      {missing.length > 0 && (
        <p role="status" className="mt-4 rounded-md border border-[var(--border)] bg-[var(--panel)] p-3 text-sm">
          No building page for: {missing.join(", ")}. {items.length ? "The others are shown below." : ""}
        </p>
      )}

      <div className="mt-5"><ComparePicker slugs={items.map((i) => i.building.slug)} /></div>

      {figures.length === 0 ? (
        <section aria-label="Start a comparison" className="glass mt-8 rounded-[28px] p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-[#0f2742]">Pick two buildings to see them side by side</h2>
          <p className="mt-1 max-w-xl text-sm text-[#5b6b80]">Search a building in the box above, or start from a ready-made pair. Each figure keeps its source and date, and nothing is ranked for you.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/compare?ids=23-marina,marina-tower" className="btn-cta">23 Marina and Marina Tower</Link>
            <Link href="/buildings" className="chip-glass border border-[rgb(15_39_66/0.15)]">Browse the building list</Link>
          </div>
        </section>
      ) : (
        <>
          {figures.length === 1 && <p className="mt-6 text-sm text-[var(--muted)]">Add at least one more building to compare.</p>}
          <CompareTable figures={figures} currency={currency} />
          <SourceNote source={`${SOURCES.dldSales}; ${SOURCES.dldRents}`} date={latestPeriod(figures)} estimate>
            Apartments only; 12 months to each building&apos;s newest sale. Gross yield = median rent ÷ median price, same bedroom type, median across types. Amounts are stored in AED{note ? `. ${note}` : ""}.
          </SourceNote>
          <p className="mt-2 text-xs text-[var(--muted)]">Share this comparison by copying the page address.</p>
        </>
      )}
    </main>
  );
}

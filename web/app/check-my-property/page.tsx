import LeadForm from "@/components/LeadForm";
import { buildingBySlug, buildingSummaries } from "@/lib/queries";
import { buildingGrossYield } from "@/lib/grossYield";
import { formatPsf, formatShortPrice, pct } from "@/lib/format";
import { getServerCurrency } from "@/lib/currency";
import { hasDatabase } from "@/lib/db";
import { getT } from "@/lib/lang";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata({ title: "Check my property", description: "Tell us the building you own or are considering and we will check it for you. No account needed.", path: "/check-my-property" });

export default async function Page({ searchParams }: { searchParams: Promise<{ building?: string }> }) {
  const { building } = await searchParams;
  const { t } = await getT();
  const b = hasDatabase() && building ? await buildingBySlug(building).catch(() => null) : null;
  const currency = await getServerCurrency();
  const rows = b ? await buildingSummaries(b.id).catch(() => []) : [];
  const all = rows.find((r) => r.rooms === -1);
  const recap = b && all ? [
    { label: t("Median sale price"), value: formatShortPrice(all.sale_median_price_12m, currency) },
    { label: t("Price / sq ft"), value: formatPsf(all.sale_median_psf_12m, currency) },
    { label: t("Gross yield (est.)"), value: pct(buildingGrossYield(rows)) },
    { label: t("Median rent"), value: all.rent_median_12m != null ? `${formatShortPrice(all.rent_median_12m, currency)}/${t("yr")}` : "–" },
  ] : [];
  return (
    <main className="mx-auto max-w-xl p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t("Check my property")}</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">{t("Own or thinking of buying in a Dubai building? Tell us which one and how to reach you. No account, no sign-in.")}</p>
      <div className="mt-6"><LeadForm property={b?.name_en ?? ""} slug={b?.slug ?? null} recap={recap} /></div>
    </main>
  );
}

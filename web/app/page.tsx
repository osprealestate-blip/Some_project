import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { BRAND } from "@/config/brand";
import SearchBox from "@/components/SearchBox";
import { compactCount, dataAsOf, homeStats } from "@/lib/homeStats";
import { getT } from "@/lib/lang";
import { getConversionNote } from "@/config/currency";
import { LAUNCH_COMMUNITIES } from "@/lib/communities";
import { getServerCurrency } from "@/lib/currency";
import { hasDatabase } from "@/lib/db";
import { day, formatPsf, formatShortPrice, pct } from "@/lib/format";
import { launchCommunities } from "@/lib/queries";
import { change } from "@/lib/stats";
import { SOURCES } from "@/lib/sources";

import { pageMetadata, SITE_NAME } from "@/lib/seo";
import { absoluteUrl, siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata({
  title: "Dubai buildings, prices, rents and yields",
  description: "Dubai, building by building: registered sale prices, rents and yields from Dubai Land Department data. Free, no login.",
  path: "/",
});

async function loadCards() {
  if (!hasDatabase()) return null;
  try {
    return await launchCommunities();
  } catch {
    return null;
  }
}

type EntryCard = { title: string; href: string; blurb: string };

const ENTRY_CARDS: EntryCard[] = [
  { title: "Explore buildings", href: "/map", blurb: "See every building on a 3D map, coloured by price, rent or yield." },
  { title: "Compare", href: "/compare", blurb: "Put up to four buildings side by side on registered prices and rents." },
  { title: "Understand investment", href: "/invest", blurb: "Yields, price per sq ft and trends by area and building." },
  { title: "Research a building", href: "/tools/fair-price", blurb: "Check an asking price against recent registered sales in the same building." },
];

async function StatsBlock() {
  const { t } = await getT();
  const stats = await homeStats();
  const asOf = stats ? null : await dataAsOf();
  const items = stats && stats.buildings > 0
    ? [
        { v: compactCount(stats.buildings), l: t("Buildings matched to DLD data") },
        { v: compactCount(stats.sales), l: t("Sales on record") },
        { v: compactCount(stats.rents), l: t("Rent contracts on record") },
      ]
    : null;
  return items ? (
    <div>
      <dl className="flex flex-wrap gap-2 sm:gap-3">
        {items.map((x) => (
          <div key={x.l} className="glass-dark stat-pill flex items-baseline gap-2.5">
            <dd className="text-xl font-semibold tabular-nums sm:text-2xl">{x.v}</dd>
            <dt className="text-xs text-white sm:text-sm">{x.l}</dt>
          </div>
        ))}
      </dl>
      {stats?.sourceDate && <p className="mt-2 ps-2 text-xs text-white">{t("Data as of")} {day(stats.sourceDate)}</p>}
    </div>
  ) : (
    <p className="glass-dark max-w-sm rounded-2xl px-4 py-3 text-sm">
      {t("Live counts are being refreshed; reload in a minute.")}
      {asOf ? ` ${t("Data as of")} ${day(asOf)}.` : ""}
    </p>
  );
}

async function StatsNote() {
  const { t } = await getT();
  const stats = await homeStats();
  if (!stats) return null;
  return <p className="mx-auto mt-2 max-w-6xl px-1 text-xs text-[var(--muted)]">{stats.placed > 0 && <>{t("{n} buildings are matched to DLD data; {m} of them are drawn on the map ({a} at an approximate position), the other {r} are listed but not placed yet.", { n: stats.buildings.toLocaleString("en-US"), m: stats.placed.toLocaleString("en-US"), a: stats.approx.toLocaleString("en-US"), r: (stats.buildings - stats.placed).toLocaleString("en-US") })}{" "}</>}{t("Counts are DLD records in our database")}{stats.sourceDate ? `, ${t("data as of")} ${day(stats.sourceDate)}` : ""}. {t("Source")}: {SOURCES.dldSales}; {SOURCES.dldRents}.</p>;
}

export default async function Home() {
  const { t } = await getT();
  const currency = await getServerCurrency();
  const conversionNote = getConversionNote(currency);
  const cards = await loadCards();
  const byCode = new Map(cards?.map((c) => [c.dm_code, c]));
  const asOf = cards?.find((c) => c.summary)?.summary?.period_end ?? null;
  const jsonLd = { "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: absoluteUrl("/", siteUrl()), inLanguage: ["en", "ar"] };
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="px-3 pt-3 sm:px-6 sm:pt-4">
        <div data-hero className="relative mx-auto max-w-6xl overflow-hidden rounded-[28px] bg-[#0f2742] text-white">
          <div className="absolute inset-x-0 top-0 h-full max-sm:h-72">
            <Image src={BRAND.hero.src} alt={t(BRAND.hero.alt)} fill priority sizes="(min-width: 1152px) 1152px, 100vw" className="object-cover object-[12%_center] max-sm:object-[2%_center]" />
            {/* Contrast overlay. Desktop: strongest behind the text on the left, lighter where the tower is. Phone: the photo sits at the top, clear,
                and fades into the navy panel the text is on, so the Burj Khalifa stays visible. */}
            <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(90deg,rgb(6_24_46/0.84)_0%,rgb(8_32_58/0.62)_45%,rgb(8_32_58/0.22)_100%)] max-sm:bg-[linear-gradient(180deg,rgb(6_24_46/0.1)_0%,rgb(6_24_46/0.25)_45%,#0f2742_100%)]" />
          </div>
          <div className="relative px-4 pb-6 pt-52 sm:px-8 sm:pt-14 lg:pb-8">
            <h1 className="max-w-2xl text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">{t("Understand Dubai, building by building")}</h1>
            <p className="mt-3 max-w-xl text-base text-white sm:text-lg">
              {t("Registered Dubai Land Department sales and rent contracts for each building. Not asking prices, not listings. Free, no login.")}
            </p>
            <div className="glass-dark mt-7 max-w-2xl rounded-[28px] p-4 sm:p-5">
              <p className="mb-3 text-base font-medium text-white sm:text-lg">{t("I want to understand a building in Dubai")}</p>
              <SearchBox variant="hero" placeholder={t("Search a building or area")} autoFocus={false} />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-sm text-white">{t("Popular")}:</span>
                <Link href="/map?building=23-marina" className="chip-glass">{t("23 Marina")}</Link>
                <Link href="/search?q=Burj%20Khalifa" className="chip-glass">{t("Burj Khalifa")}</Link>
                <Link href="/map" className="chip-glass">{t("Explore buildings")}</Link>
              </div>
            </div>
            <div className="mt-6">
              <Suspense fallback={<div className="h-12 w-64" aria-hidden="true" />}><StatsBlock /></Suspense>
            </div>
            <p className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
              <Link href="/off-plan" className="inline-flex min-h-11 items-center text-white underline underline-offset-4">{t("Off-plan projects")}</Link>
              <span className="rounded-full bg-[#06182e]/80 px-3 py-1 text-xs text-white">
                {t("Photo")}: <a className="underline" href={BRAND.hero.sourceUrl} target="_blank" rel="noopener noreferrer">{BRAND.hero.credit}</a>, <a className="underline" href={BRAND.hero.licenceUrl} target="_blank" rel="noopener noreferrer">{BRAND.hero.licence}</a>
              </span>
            </p>
          </div>
        </div>
        <Suspense fallback={null}><StatsNote /></Suspense>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h2 className="mb-4 text-base font-semibold">{t("Where do you want to start?")}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ENTRY_CARDS.map((card) => (
            <Link key={card.title} href={card.href} className="glass glass-lift flex min-h-28 flex-col justify-center rounded-3xl p-5">
              <span className="text-base font-semibold">{t(card.title)} <span aria-hidden="true" className="text-[var(--accent)] rtl:inline-block rtl:rotate-180">→</span></span>
              <span className="mt-1 text-sm text-[#5b6b80]">{t(card.blurb)}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
        <h2 className="text-base font-semibold">{t("Launch areas")}</h2>
        {!cards ? (
          <div className="mt-3 rounded-lg border border-dashed border-[var(--border)] p-4 text-sm text-[var(--muted)]">
            <p className="font-medium text-[var(--fg)]">{t("Limited information available")}</p>
            <p className="mt-1">{t("Area figures are not available right now. The map and tools still work.")}</p>
          </div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {LAUNCH_COMMUNITIES.map((c) => {
              const d = byCode.get(c.code);
              const s = d?.summary;
              const lfl = s?.like_for_like_change ?? null;
              const yoy = lfl ?? change(s?.sale_median_psf_12m, s?.sale_median_psf_prev_12m);
              return (
                <Link key={c.code} href={`/community/${c.code}`} className="glass glass-lift rounded-3xl p-5">
                  <div className="font-medium">{t(c.label)}</div>
                  <div className="text-xs text-[var(--muted)]">{c.officialName}{c.scope ? " (incl. JBR, Bluewaters, Dubai Harbour)" : ""}</div>
                  {s ? (
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <div><dt className="text-xs text-[#5b6b80]">{t("Median price")}</dt><dd className="text-xl font-semibold tabular-nums text-[#0f2742]">{formatPsf(s.sale_median_psf_12m, currency)}</dd></div>
                      <div><dt className="text-xs text-[var(--muted)]">{lfl != null ? t("Year on year, same towers") : t("Year on year")}</dt><dd className="tabular-nums">{pct(yoy, 1, true)}</dd></div>
                      <div><dt className="text-xs text-[var(--muted)]">{t("Median rent")}</dt><dd className="tabular-nums">{formatShortPrice(s.rent_median_12m, currency)}/{t("yr")}</dd></div>
                      <div><dt className="text-xs text-[var(--muted)]">{t("Buildings")}</dt><dd className="tabular-nums">{d?.buildings ?? "–"}</dd></div>
                    </dl>
                  ) : (
                    <p className="mt-3 text-sm text-[var(--muted)]">{t("Limited information available. Figures appear once DLD data is loaded.")}</p>
                  )}
                </Link>
              );
            })}
          </div>
        )}
        {asOf && <p className="mt-2 text-xs text-[var(--muted)]">{t("Apartments, 12 months to")} {day(asOf)}. {t("Source")}: {SOURCES.dldSales}; {SOURCES.dldRents}.</p>}
        {conversionNote && <p className="mt-1 text-xs text-[var(--muted)]">{conversionNote}</p>}

      </section>
    </main>
  );
}

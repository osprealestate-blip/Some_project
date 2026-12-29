import { LIKELY_OFFPLAN, LIKELY_OFFPLAN_HINT, POSITION_UNKNOWN, POSITION_UNKNOWN_HINT, placementFlags } from "@/lib/placementFlag";
import Link from "next/link";
import { notFound } from "next/navigation";
import BuildingMap from "@/components/LazyBuildingMap";
import { isKind, KIND_LABEL, kindSourceNote } from "@/lib/buildingKind";
import GoldenVisaChecker from "@/components/GoldenVisaChecker";
import LineChart from "@/components/LineChart";
import MonthlyCostCalculator from "@/components/MonthlyCostCalculator";
import AtAGlance from "@/components/AtAGlance";
import KeyDistances from "@/components/KeyDistances";
import NearbyPanel from "@/components/NearbyPanel";
import NoData from "@/components/NoData";
import RoomsTable from "@/components/RoomsTable";
import SourceNote from "@/components/SourceNote";
import DeveloperRow from "@/components/DeveloperRow";
import { buildingDeveloper } from "@/lib/developerQueries";
import Term from "@/components/Term";
import KeyTerms from "@/components/KeyTerms";
import Section from "@/components/Section";
import BuildingGallery from "@/components/BuildingGallery";
import DataBadge from "@/components/DataBadge";
import SchoolSummary from "@/components/SchoolSummary";
import AboutNumbers from "@/components/AboutNumbers";
import PrintButton from "@/components/PrintButton";
import BuyChecklist from "@/components/BuyChecklist";
import WhatsAppButton from "@/components/WhatsAppButton";
import ActivityExplainer from "@/components/ActivityExplainer";
import ComparableSales from "@/components/ComparableSales";
import RentEvidence from "@/components/RentEvidence";
import CoverageNotice from "@/components/CoverageNotice";
import EvidenceProfile from "@/components/EvidenceProfile";
import RentVsBuy from "@/components/RentVsBuy";
import BeforeYouSign from "@/components/BeforeYouSign";
import BuildingSummaryBar from "@/components/BuildingSummaryBar";
import { dataConfidence } from "@/lib/confidence";
import { lifeScore } from "@/lib/lifeScore";
import { isUsablePlace } from "@/lib/placeNames";
import { beforeYouSign } from "@/lib/beforeYouSign";
import { evidenceProfile } from "@/lib/evidenceProfile";
import { rentVsBuyRows } from "@/lib/rentVsBuy";
import { resolveServiceCharge } from "@/lib/serviceCharge";
import { EMPTY_TEXT, evidenceState } from "@/lib/coverage";
import Stat from "@/components/Stat";
import ViewToggle from "@/components/ViewToggle";
import FavouriteButton from "@/components/FavouriteButton";
import { convertFromAed, getConversionNote } from "@/config/currency";
import { getServerCurrency } from "@/lib/currency";
import { getT } from "@/lib/lang";
import { hasDatabase } from "@/lib/db";
import { count, day, formatMoney, formatPsf, formatShortPrice, pct, roomsLabel, sqft } from "@/lib/format";
import {
  activityPeriods, buildingBySlug, buildingServiceCharge, communityServiceCharge, buildingImages, freshnessStamps, buildingSeries, buildingSummaries, communitySummaries, isOffPlanOnly, nearbyPlaces, nearestFacilities, offPlanRentEstimate, schoolRatingCounts,
  recentSales, salePriceRanges, siblingBuildings,
} from "@/lib/queries";
import { buildingVerdict } from "@/lib/verdict";
import { yieldCaution, psfCaution } from "@/lib/yieldCaution";
import { buildingGrossYield, YIELD_BEDROOM_NOTE } from "@/lib/grossYield";
import { buildingBenchmark } from "@/lib/benchmark";
import { SOURCES } from "@/lib/sources";
import { buildingChange, changeCaution, median } from "@/lib/stats";

const METHOD_TEXT: Record<string, string> = {
  land_number: "DLD sales matched by name, confirmed by the DLD plot number",
  land_number_tower: "DLD sales matched by name; tower picked on a shared DLD plot",
  land_number_plot: "DLD sales matched by name to a DLD plot with several towers",
  name: "DLD sales matched by building name",
  manual: "Checked by hand",
  greenlist: "Name from our 2025 property list; DLD sales matched by building name",
};

const POSITION_TEXT: Record<string, string> = {
  osm: "Map position from OpenStreetMap.",
  search: "Map position from OpenStreetMap's place search.",
  manual: "Map position placed by hand.",
  plot: "Approximate map position: another tower on the same plot.",
  project: "Approximate map position: another tower of the same project.",
  site: "Approximate map position: the development's site in OpenStreetMap.",
};

type Props = { slug: string; variant?: "page" | "panel" };

/** Everything shown for one building. The standalone page and the panel over the map both render this. */
const USE_NAME: Record<string, string> = { residential: "Residential", commercial: "Commercial", mixed: "Mixed-use", hotel: "Hotel" };

export default async function BuildingDetail({ slug, variant = "page" }: Props) {
  const panel = variant === "panel";
  if (!hasDatabase()) {
    return <main className="mx-auto max-w-5xl p-4 sm:p-6"><h1 id={panel ? "building-panel-title" : undefined} className="text-xl font-semibold">Building</h1><div className="mt-4"><NoData /></div></main>;
  }
  const b = await buildingBySlug(slug);
  if (!b) notFound();
  const { t } = await getT();
  const currency = await getServerCurrency();
  const conversionNote = getConversionNote(currency);
  const [summaries, series, sales, places, siblings, images, communityRows, facilities, schools, stamps] = await Promise.all([
    buildingSummaries(b.id), buildingSeries(b), recentSales(b.id, 40), nearbyPlaces(b), siblingBuildings(b), buildingImages(b.id),
    communitySummaries(b.community_id), b.lng != null && b.lat != null ? nearestFacilities(b.lng, b.lat) : Promise.resolve([]),
    b.lng != null && b.lat != null ? schoolRatingCounts(b.lng, b.lat) : Promise.resolve([]),
    freshnessStamps(),
  ]);
  const devInfo = await buildingDeveloper(b.project_id);
  const all = summaries.find((s) => s.rooms === -1);
  const noRent = all?.rent_median_12m == null && series.rentLevel == null;
  const periods = await activityPeriods(b.id).catch(() => null);
  const unfinished = await isOffPlanOnly(b.id); // every sale in 24 months was off-plan
  const offPlan = noRent && unfinished;
  const offPlanRents = offPlan ? await offPlanRentEstimate(b) : [];
  const yoy = buildingChange(all?.sale_median_psf_12m, all?.sale_median_psf_prev_12m, all?.sale_count_12m);
  // One shared computation (lib/grossYield.ts) for the page, the map card, Compare and Before you sign.
  const midYield = buildingGrossYield(summaries);
  const rentLevel = all?.rent_level ?? series.rentLevel;
  const periodEnd = all?.period_end ?? null;
  const glanceYield = midYield;
  const communityAll = communityRows.find((r) => r.rooms === -1);
  const yieldNote = offPlan ? null : yieldCaution({ yield: glanceYield, sales: all?.sale_count_12m ?? 0, rents: all?.rent_count_12m ?? 0 });
  const bench = await buildingBenchmark(b, communityRows);
  const verdict = buildingVerdict({
    psf: all?.sale_median_psf_12m ?? null, yield: glanceYield, sales: all?.sale_count_12m ?? 0, communityName: bench.name,
    communityPsf: bench.psf, communityYield: bench.yield,
  });
  const placed = b.lng != null && b.lat != null;
  const flags = placementFlags({ placed, offPlan });
  const [scBuilding, scCommunity] = await Promise.all([buildingServiceCharge(b.id).catch(() => null), communityServiceCharge(b.community_id).catch(() => null)]);
  const serviceCharge = resolveServiceCharge(scBuilding, scCommunity);
  const evidence = evidenceProfile({
    serviceCharge: scBuilding ? { psf: scBuilding.psf, year: scBuilding.budget_year } : null,
    sales12m: all?.sale_count_12m, rent: { rentLevel, rentCount: all?.rent_count_12m, communityRent: communityAll?.rent_median_12m ?? null, offPlan },
    geomSource: placed ? b.geom_source : null, floors: b.floors, unitCount: b.unit_count, completionYear: b.completion_year,
  });
  const priceRanges = await salePriceRanges(b.id, periodEnd).catch(() => []);
  const sign = beforeYouSign({
    summaries, serviceCharge, associationName: scBuilding?.assoc_name ?? null, verdict, grossYield: glanceYield,
    rentLevel: noRent ? null : rentLevel ?? null, communityRent: communityAll?.rent_median_12m ?? null, offPlan, sales12m: all?.sale_count_12m,
  });
  const rentVsBuy = rentVsBuyRows(summaries, priceRanges, serviceCharge.psf);

  return (
    <main className={panel ? "p-4 sm:p-5" : "mx-auto max-w-5xl p-4 sm:p-6"}>
      {!panel && (
        <Link href={`/map?building=${encodeURIComponent(b.slug)}`} className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-sm font-medium hover:border-[var(--accent)]">
          <span aria-hidden>←</span> Back to map
        </Link>
      )}
      <nav className="text-xs text-[var(--muted)]">
        {b.dm_code ? <Link className="link" href={`/community/${b.dm_code}`}>{b.community}</Link> : b.community}
      </nav>
      <h1 id={panel ? "building-panel-title" : undefined} className="mt-1 text-2xl font-semibold">{b.name_en}</h1>
      {(offPlan || flags.positionUnknown) && (
        <p className="mt-1 flex flex-wrap gap-1.5">
          {flags.likelyOffPlan ? <span className="rounded-full border border-[var(--accent)] px-2.5 py-0.5 text-xs font-semibold" title={t(LIKELY_OFFPLAN_HINT)}>{t(LIKELY_OFFPLAN)}</span>
            : offPlan && <span className="rounded-full border border-[var(--accent)] px-2.5 py-0.5 text-xs font-semibold" title={t("Every sale here in the last 24 months was off-plan, so the building is not completed yet.")}>{t("Off-plan")}</span>}
          {flags.positionUnknown && <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-xs font-semibold text-[var(--muted)]" title={t(POSITION_UNKNOWN_HINT)}>{t(POSITION_UNKNOWN)}</span>}
        </p>
      )}
      <p className="text-sm text-[var(--muted)]">
        {b.community}{b.community !== b.community_official ? ` (${b.community_official})` : ""}
        {b.project && b.project.toLowerCase() !== b.name_en.toLowerCase() ? ` · Project: ${b.project}` : ""}
        {b.floors ? ` · ${b.floors} floors` : ""}
        {b.unit_count ? ` · ${count(b.unit_count)} units` : ""}
      </p>
      {devInfo && <DeveloperRow info={devInfo} />}
      {USE_NAME[b.building_type ?? ""] && (
        <p className="mt-1 text-xs text-[var(--muted)]" title={t("Use is taken from the property types in DLD sales and rent records.")}>
          <span className="rounded-full border border-[var(--border)] px-2 py-0.5">{t(USE_NAME[b.building_type!])}</span>
          {b.building_type === "commercial" || b.building_type === "mixed" ? ` ${t("Prices and rents here cover residential units only.")}` : ""}
        </p>
      )}
      {b.building_kind && isKind(b.building_kind) && b.building_kind_source && (
        <p className="mt-1 text-xs text-[var(--muted)]">
          <span className="rounded-full border border-[var(--border)] px-2 py-0.5">{t(KIND_LABEL[b.building_kind])}</span>{" "}
          {kindSourceNote({ kind: b.building_kind, source: b.building_kind_source, confidence: b.building_kind_confidence ?? "low", basis: b.building_kind_basis }, t)}
        </p>
      )}
      {!panel && <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"><Link className="link" href={`/compare?ids=${b.slug}`}>Compare with other buildings</Link><PrintButton /></p>}
      {!panel && (
        <BuildingSummaryBar
          name={b.name_en}
          slug={b.slug}
          cta={t("Check my property")}
          confidenceLabel={t("Data confidence")}
          confidence={dataConfidence(all?.sale_count_12m, t)}
          figures={[
            { label: t("Median sale price"), value: formatShortPrice(all?.sale_median_price_12m, currency) },
            { label: t("Price / sq ft"), value: formatPsf(all?.sale_median_psf_12m, currency) },
            ...(offPlan ? [] : [
              { label: t("Gross yield (est.)"), value: pct(glanceYield) },
              { label: t("Median rent"), value: all?.rent_median_12m != null ? `${formatShortPrice(all?.rent_median_12m, currency)}/${t("yr")}` : "–" },
            ]),
            { label: t("Life Score"), value: placed && places.length > 0 ? `${lifeScore(places.filter(isUsablePlace)).score}/100` : "–" },
          ]}
          links={[
            { href: "#before-you-sign", label: t("Before you sign") },
            { href: "#key-figures", label: t("Key figures") },
            { href: "#ownership-costs", label: t("Ownership costs") },
            { href: "#nearby", label: t("Nearby") },
            { href: "#about-numbers", label: t("About these numbers") },
          ]}
        />
      )}
      <WhatsAppButton name={b.name_en} slug={b.slug} compact />
      <AtAGlance
        verdict={verdict}
        tiles={[
          { label: "Price per sq ft", value: formatPsf(all?.sale_median_psf_12m, currency) },
          ...(offPlan ? [{ label: "Status", value: t("Off-plan") }] : [
            { label: "Gross yield (est.)", value: pct(glanceYield) },
            { label: "Median annual rent", value: formatShortPrice(all?.rent_median_12m, currency) },
          ]),
          { label: "Sales, 12 months", value: count(all?.sale_count_12m ?? 0) },
        ]}
        facilities={facilities}
      />
      <p className="mt-1 text-xs text-[var(--muted)]">Estimate based on DLD data to {day(periodEnd)}. Not a valuation or financial advice.</p>
      <BuildingGallery images={images} name={b.name_en} />
      <FavouriteButton slug={b.slug} name={b.name_en} />
      <DataBadge saleCount={all?.sale_count_12m} periodEnd={periodEnd} />
      {!panel && <p className="mt-2 text-sm text-[var(--muted)]">{t("Data confidence")}: <strong className="text-[var(--fg)]">{dataConfidence(all?.sale_count_12m, t).label}</strong>. {dataConfidence(all?.sale_count_12m, t).detail}. {t("Strong is 15 or more sales in 12 months, Limited is 5 to 14, Low is under 5.")}</p>}
      <CoverageNotice dmCode={b.dm_code} stamps={stamps} />
      {evidenceState(all?.sale_count_12m) !== "ok" && (
        <p className="mt-2 rounded-lg border border-dashed border-[var(--border)] p-3 text-sm text-[var(--muted)]">
          {evidenceState(all?.sale_count_12m) === "none" ? EMPTY_TEXT.noSales : EMPTY_TEXT.thinSales}
        </p>
      )}
      {noRent && !offPlan && (all?.sale_count_12m ?? 0) > 0 && <p className="mt-2 text-sm text-[var(--muted)]">{EMPTY_TEXT.noRents}</p>}
      <BeforeYouSign data={sign} periodEnd={periodEnd} currency={currency} slug={b.slug} />
      <RentVsBuy rows={rentVsBuy} periodEnd={periodEnd} currency={currency} serviceCharge={serviceCharge} />
      <EvidenceProfile rows={evidence} />
      <ViewToggle />

      <section id="key-figures" aria-label="Key figures" className={`mt-4 grid grid-cols-2 gap-3 ${panel ? "" : "sm:grid-cols-3 lg:grid-cols-5"}`}>
        <Stat label="Median sale price" value={formatShortPrice(all?.sale_median_price_12m, currency)} note={`${count(all?.sale_count_12m ?? 0)} sales in 12 months`} meaning="Half of the apartments sold here in the last 12 months went for less than this." />
        <Stat term="price-per-sq-ft" label="Median price per sq ft" value={formatPsf(all?.sale_median_psf_12m, currency)} meaning="Price for each square foot, so flats of different sizes can be compared." />
        <Stat label="Change on a year earlier" value={pct(yoy, 1, true)} note={changeCaution(yoy) ?? (yoy == null ? "Needs at least 5 sales" : "Median per sq ft")} meaning="Compares the last 12 months with the 12 before. It also reflects which flats happened to sell, not only prices." />
        {!offPlan && <Stat label={rentLevel === "project" ? "Project median annual rent" : rentLevel === "estimated" ? "Median annual rent (estimated)" : "Median annual rent"} value={formatShortPrice(all?.rent_median_12m, currency)} note={rentLevel === "project" ? (unfinished ? "Off-plan: this is the whole project's rent, not this tower's" : "Whole project (rents are filed per project, not per tower)") : rentLevel === "estimated" ? `Estimated: ${count(all?.rent_count_12m ?? 0)} contracts, some placed by unit size` : `${count(all?.rent_count_12m ?? 0)} contracts`} meaning="Typical yearly rent on contracts registered in the last 12 months." />}
        {!offPlan && <Stat term="gross-yield" label="Gross yield (estimate)" value={pct(midYield)} note={YIELD_BEDROOM_NOTE} meaning="Yearly rent as a share of the price, before service charges and other costs. Not a promised return." />}
      </section>
      {yieldNote && <p role="note" className="mt-2 rounded-md border border-amber-300/40 bg-amber-300/10 px-3 py-2 text-sm">{t(yieldNote)}</p>}
      {psfCaution(all?.sale_median_psf_12m) && <p role="note" className="mt-2 rounded-md border border-amber-300/40 bg-amber-300/10 px-3 py-2 text-sm">{t(psfCaution(all?.sale_median_psf_12m)!)}</p>}
      <RentEvidence rentLevel={rentLevel} rentCount={all?.rent_count_12m} communityRent={communityAll?.rent_median_12m ?? null} offPlan={offPlan} />
      <SourceNote source={`${SOURCES.dldSales}; ${SOURCES.dldRents}`} date={periodEnd} estimate>
        Apartments only; 12 months to the newest sale. Gross yield = median rent ÷ median price, same bedroom type.{conversionNote ? ` ${conversionNote}` : ""}
      </SourceNote>
      <KeyTerms />

      {panel && <nav aria-label="On this page" className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <a className="link adv-only" href="#sale-prices">Sale prices and rentals</a>
        <a className="link adv-only" href="#history">History</a>
        <a className="link adv-only" href="#recent-sales">Comparable sales</a>
        <a className="link" href="#ownership-costs">Ownership costs</a>
        <a className="link" href="#nearby">Nearby</a>
        <a className="link" href="#about-numbers">About these numbers</a>
        <a className="link adv-only" href="#methodology">Data and methodology</a>
      </nav>}

      {offPlan && (
        <section className="mt-8 rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4">
          <h2 className="text-base font-semibold">{t("Off-plan: no rent yet")}</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {t("Every sale here in the last 24 months was off-plan, so the building is not completed yet and has no rent contracts.")}
            {offPlanRents.length ? " For comparison, this is what flats of a similar size rent for in the same community:" : ""}
          </p>
          {offPlanRents.length > 0 && (
            <div className="mt-2 overflow-x-auto"><table className="w-full whitespace-nowrap text-sm tabular-nums [&_td]:pe-3 [&_th]:pe-3">
              <thead className="text-xs text-[var(--muted)]">
                <tr className="border-b border-[var(--border)]">
                  <th className="py-1 text-start font-medium">Type</th>
                  <th className="py-1 text-end font-medium">Size compared</th>
                  <th className="py-1 text-end font-medium">Median annual rent*</th>
                  <th className="py-1 text-end font-medium">Contracts</th>
                </tr>
              </thead>
              <tbody>
                {offPlanRents.map((r) => (
                  <tr key={r.rooms} className="border-b border-[var(--border)]">
                    <td className="py-1.5">{roomsLabel(r.rooms)}</td>
                    <td className="py-1.5 text-end">{sqft(r.sizeLow)} to {sqft(r.sizeHigh)}</td>
                    <td className="py-1.5 text-end">{formatMoney(r.median, currency)}</td>
                    <td className="py-1.5 text-end">{count(r.count)}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
          <SourceNote source={SOURCES.dldRents} date={offPlanRents[0]?.to ?? periodEnd} estimate>
            * Estimate from other buildings in {b.community}, not rents of this building.
          </SourceNote>
        </section>
      )}

      <Section id="sale-prices" title="Sale prices and rentals" adv>
        <RoomsTable rows={summaries} currency={currency} />
        <p className="mt-1 text-xs text-[var(--muted)]">* Estimate. Rows need 3 or more deals for a median.{rentLevel === "project" ? " Rents are for the whole project, because DLD rent contracts name the project, not the tower." : ""}{rentLevel === "estimated" ? " Rent contracts do not name the tower, so some were placed in this building because their exact size and bedrooms match flats sold here and in no other tower nearby. Estimated." : ""}</p>
      </Section>

      <Section id="history" title="History" adv>
        {periods && <div className="mb-4"><ActivityExplainer {...periods} /></div>}
        <div className={`grid gap-6 [&>*]:min-w-0 ${panel ? "" : "lg:grid-cols-2"}`}>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4">
            <LineChart title="Median sale price per sq ft, by quarter" points={series.sales} unit="psf" countLabel="sales" currency={currency} />
            <SourceNote source={SOURCES.dldSales} date={periodEnd} />
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4">
            <LineChart title={`Median annual rent, by quarter${series.rentLevel === "project" ? " (whole project)" : series.rentLevel === "estimated" ? " (estimated)" : ""}`} points={series.rents} unit="aed" countLabel="contracts" currency={currency} />
            <SourceNote source={SOURCES.dldRents} date={periodEnd} />
          </div>
        </div>
      </Section>

      <Section id="recent-sales" title="Comparable sales" adv>
        <ComparableSales rows={sales} currency={currency} />
        <SourceNote source={SOURCES.dldSales} date={periodEnd}>Last 40 counted sales. Market fields only: no unit numbers, floors or parties. A price here is what that flat sold for, not what yours would.</SourceNote>
      </Section>

      <Section id="ownership-costs" title="Ownership costs">
        <div className={`grid gap-6 [&>*]:min-w-0 ${panel ? "" : "lg:grid-cols-2"}`}>
          <MonthlyCostCalculator rows={summaries} periodEnd={periodEnd} currency={currency} serviceCharge={serviceCharge} />
          <GoldenVisaChecker rows={summaries} periodEnd={periodEnd} currency={currency} />
        </div>
      </Section>

      <Section id="nearby" title="Nearby">
        <div className={`grid gap-6 [&>*]:min-w-0 ${panel ? "" : "lg:grid-cols-[1fr_1fr]"}`}>
          <NearbyPanel places={places} placed={placed} />
          {/* In the panel the big map behind already shows the building, highlighted. */}
          {!panel && (
            <div className="h-72 overflow-hidden rounded-lg border border-[var(--border)] lg:h-auto lg:min-h-72">
              {placed ? <BuildingMap focus={{ lng: b.lng!, lat: b.lat! }} currency={currency} controls="legend" /> : <div className="flex h-full items-center justify-center p-4 text-sm text-[var(--muted)]">Map position not confirmed yet.</div>}
            </div>
          )}
        </div>
        {placed && schools.length > 0 && <div className="mt-6"><SchoolSummary rows={schools} sourceDate={places.find((p) => p.category === "school")?.source_date} /></div>}
        {placed && (
          <div className="mt-6">
            <h3 className="text-sm font-semibold">How far to key places</h3>
            <div className="mt-2"><KeyDistances lng={b.lng!} lat={b.lat!} places={places} /></div>
          </div>
        )}
      </Section>

      <section className={`mt-8 grid gap-3 ${panel ? "" : "sm:grid-cols-2"}`}>
        <Link href={`/tools/fair-price?building=${b.slug}`} className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4 hover:border-[var(--accent)]">
          <div className="font-medium">Is an asking price fair here?</div>
          <p className="mt-1 text-sm text-[var(--muted)]">Check it against recent sales in {b.name_en}.</p>
        </Link>
        <Link href={`/tools/rent-increase?building=${b.slug}`} className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4 hover:border-[var(--accent)]">
          <div className="font-medium">Renewing a lease here?</div>
          <p className="mt-1 text-sm text-[var(--muted)]">See the most the rent can go up.</p>
        </Link>
      </section>

      <section className="mt-8 rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4 print:hidden">
        <div className="font-medium">Own or buying in {b.name_en}?</div>
        <p className="mt-1 text-sm text-[var(--muted)]">Ask us to check it for you. No account needed.</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <WhatsAppButton name={b.name_en} slug={b.slug} />
          <Link href={`/check-my-property?building=${b.slug}`} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white">Check my property</Link>
        </div>
      </section>

      {siblings.length > 0 && (
        <section className="mt-8">
          <h2 className="text-base font-semibold">Other buildings in {b.project}</h2>
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            {siblings.map((s) => <li key={s.slug}><Link className="link" href={`/building/${s.slug}`}>{s.name_en}</Link></li>)}
          </ul>
        </section>
      )}

      <p className="hidden text-xs print:block">Printed from the building page for {b.name_en}, {b.community}. Data from DLD open data to {day(periodEnd)}. Estimate based on DLD data. Not a valuation or financial advice.</p>
      <BuyChecklist offPlan={offPlan} sales12m={all?.sale_count_12m ?? 0} rentLevel={noRent ? null : rentLevel ?? null} rentCount={all?.rent_count_12m ?? 0} hasCompletionYear={b.completion_year != null} serviceChargeKind={serviceCharge.kind} />

      <AboutNumbers periodEnd={periodEnd} saleCount={all?.sale_count_12m} rentCount={all?.rent_count_12m} rentLevel={rentLevel} offPlan={offPlan} />

      <Section id="methodology" title="Data and methodology" adv open={false}>
        <p className="text-xs text-[var(--muted)]">
          {METHOD_TEXT[b.match_method ?? "name"] ?? METHOD_TEXT.name}. Names seen in DLD files: {b.aliases.slice(0, 6).join(", ")}.
          {b.geom_source ? ` ${POSITION_TEXT[b.geom_source] ?? ""}` : " Not on the map yet."}
          {" "}Something wrong? Building pages are hand-checked first in Dubai Marina, JVC and Business Bay.{" "}
          <Link className="link" href="/how-it-works">How the figures are made</Link>.
        </p>
      </Section>
    </main>
  );
}

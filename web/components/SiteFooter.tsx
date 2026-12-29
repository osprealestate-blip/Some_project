import Link from "next/link";
import { getT } from "@/lib/lang";
import { DISCLAIMER } from "@/lib/sources";
import { getDataDate } from "@/lib/dataDate";
import { day } from "@/lib/format";
import { BRAND } from "@/config/brand";

export default async function SiteFooter() {
  const { t } = await getT();
  const dataDate = await getDataDate();
  return (
    <footer className="mt-12 border-t border-[var(--border)] px-4 py-6 text-xs text-[var(--muted)]">
      <div className="mx-auto max-w-6xl space-y-1">
        <p>{t(DISCLAIMER)}</p>
        {dataDate && <p>{t("Data up to")} <strong className="font-medium text-[var(--fg)]">{day(dataDate)}</strong>. {t("Sales and rents are DLD open data and are refreshed in batches, so the newest days are not included.")}</p>}
        <p>
          {t("Photo")}: <a className="underline" href={BRAND.hero.sourceUrl} target="_blank" rel="noopener noreferrer">{BRAND.hero.credit}</a>, <a className="underline" href={BRAND.hero.licenceUrl} target="_blank" rel="noopener noreferrer">{BRAND.hero.licence}</a>
        </p>
        <p>
          {t("Sales and rents: Dubai Land Department open data (Dubai Pulse). Places: KHDA, DHA and © OpenStreetMap contributors. Community boundaries: Dubai Municipality.")}{" "}
          <Link className="underline" href="/how-it-works">{t("How the figures are made")}</Link> · <Link className="underline" href="/favourites">{t("Saved buildings")}</Link> · <Link className="underline" href="/contact">{t("Contact")}</Link> · <Link className="underline" href="/privacy">{t("Privacy")}</Link>
        </p>
      </div>
    </footer>
  );
}

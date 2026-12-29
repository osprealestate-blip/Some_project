import Link from "next/link";
import SearchBox from "./SearchBox";
import CurrencySwitcher from "./CurrencySwitcher";
import MobileNav from "./MobileNav";
import NavLinks from "./NavLinks";
import { getServerCurrency } from "@/lib/currency";
import { getT } from "@/lib/lang";
import { LangSwitch } from "./LangProvider";
import { MAIN_NAV } from "@/lib/nav";
import { CURRENCY_SWITCH_ENABLED } from "@/config/currency";
import { BRAND } from "@/config/brand";

export default async function SiteHeader() {
  const currency = await getServerCurrency();
  const { t } = await getT();

  return (
    <header className="glass sticky top-0 z-40 rounded-none border-x-0 border-t-0 border-b-[rgb(15_39_66/0.1)] shadow-[0_8px_30px_rgb(15_39_66/0.08)] [--header-h:3.5rem] md:[--header-h:4rem]">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-x-4 px-4 md:h-16">
        <Link href="/" className="flex items-center gap-2 whitespace-nowrap font-semibold text-[#0f2742]">
          <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-[var(--brand-blue)] to-[var(--brand-teal)] shadow-[inset_0_1px_0_rgb(255_255_255/0.5)]">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"><path d="M5 20V10m5 10V4m5 16v-8m5 8V8" /></svg>
          </span>
          <span className="md:hidden">{t(BRAND.shortName)}</span>
          <span className="hidden md:inline">{t(BRAND.name)}</span>
        </Link>
        <nav aria-label={t("Main")} className="ms-4 hidden md:block">
          <NavLinks items={MAIN_NAV} className="flex items-center gap-5 text-sm" linkClassName="whitespace-nowrap py-2" />
        </nav>
        <div className="ms-auto hidden min-w-0 flex-1 items-center justify-end gap-2 md:flex">
          {CURRENCY_SWITCH_ENABLED && <CurrencySwitcher initialCurrency={currency} />}
          <LangSwitch />
          <div className="w-full min-w-0 max-w-56 lg:max-w-72"><SearchBox variant="quiet" placeholder={t("Search a building or area")} /></div>
        </div>
        <div className="ms-auto md:hidden">
          <MobileNav>
            <SearchBox variant="quiet" placeholder={t("Search a building or area")} />
            <div className="flex items-center gap-2 text-sm text-[var(--muted)]">{CURRENCY_SWITCH_ENABLED && <><span>{t("Currency")}</span><CurrencySwitcher initialCurrency={currency} /></>}<LangSwitch /></div>
          </MobileNav>
        </div>
      </div>
    </header>
  );
}

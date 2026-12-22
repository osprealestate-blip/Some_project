import type { Metadata, Viewport } from "next";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { siteUrl } from "@/lib/site";
import { SITE_NAME } from "@/lib/seo";
import { LangPage, LangProvider } from "@/components/LangProvider";
import { dirOf, makeT } from "@/lib/i18n";
import { getServerLang } from "@/lib/lang";
import { BubbleProvider } from "@/components/Bubble";
import BottomNav from "@/components/BottomNav";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: "Dubai, building by building: prices, rents and yields from official DLD open data.",
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_AE" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getServerLang();
  const t = makeT(lang);
  return (
    <html lang={lang} dir={dirOf(lang)}>
      <body className="antialiased">
        <BubbleProvider>
        <LangProvider lang={lang}>
          <a href="#main" className="skip-link">{t("Skip to content")}</a>
          <SiteHeader />
          <div id="main" tabIndex={-1} className="flex-1 outline-none"><LangPage>{children}</LangPage></div>
          <SiteFooter />
          <BottomNav />
        </LangProvider>
        </BubbleProvider>
      </body>
    </html>
  );
}

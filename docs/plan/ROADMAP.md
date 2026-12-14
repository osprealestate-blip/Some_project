# Roadmap: what makes the app stand out, and how to build it

Written 5 Dec 2026 after reading the repo, the earlier reports in the project folder, checking the live VPS
site on a phone-size screen, and web research on competitors. Read `docs/PROJECT-BRIEF.md` first.

No time estimates. Work is ordered by impact and scope. Size: **S** = one small PR, **M** = one PR with
several files, **L** = several PRs or needs data work on the PC/VPS.

---

## 1. The picture in one diagram

```mermaid
flowchart LR
  A["A. Foundations<br/>safe, fast, findable"] --> B["B. The building check<br/>our selling point"]
  B --> C["C. Renters<br/>biggest audience"]
  B --> D["D. Coverage and data quality<br/>(runs alongside)"]
  C --> E["E. Growth on zero budget"]
  D --> E
  E --> F["F. Polish list<br/>small details"]
```

Plain words: first make the site safe and fast (A). Then make every building page answer
"should I sign?" without giving a verdict (B). Then serve renters, who are most of the traffic (C).
Keep filling data gaps the whole time (D). Then bring people in for free (E). The polish list (F) is
picked up in small pieces at any time.

---

## 2. Research summary

### What people actually ask (from buyer guides and our own audits)
1. "Is this asking price fair?" (the biggest one; Bayut says half of Dubai buyers check its estimate before a deal).
2. "What will it really cost me?" Buyers budget only the price; fees add about 7 to 10% (4% DLD, trustee,
   title deed, agent 2% plus VAT, mortgage registration, bank processing, valuation), and service charges
   run from about AED 8 to 35+ per sq ft a year.
3. "What rent will I get / pay, and is my renewal fair?"
4. "Is this building OK?" (age, completion, service charge, how many sales, is it being handed over late).
5. "What is nearby?" (metro, schools, clinics, supermarkets, parks).

### Competitors (checked 5 Dec 2026)
| Product | Free? | Building level? | Weak spot we can beat |
| --- | --- | --- | --- |
| DXBinteract | Free, no sign-up; paid API | Yes, building and unit history | Made for professionals: dense, little explanation, no owning-cost view |
| Bayut (TruEstimate, Sales and Rental History) | Estimate free; history needs login (Jul 2026) | Yes | Login wall, listings and an AI estimate mixed in |
| Property Finder (Data Guru) | Free | Area level mostly | Listing site first |
| Dubai REST (DLD) | Free, official | Partly, split across services | Not building first, many separate screens |
| Property Monitor, REIDIN | Paid (thousands of AED a year) | Monitor yes, REIDIN no | Not for the public |

**Conclusion:** "free and no login" is no longer unique (DXBinteract). What is unique is
**plain-language answers on one phone screen per building, with the building's own filed service charge,
real owning cost, evidence strength and sources.** That is the selling point to sharpen.

### What we already do better
- One page per building with price, rents by bedroom, rent vs own side by side, the building's own RERA
  service charge where filed, evidence strength, nearby places, sources and dates.
- 3D map of the city, villa clusters, off-plan handover views, Arabic, compare up to 4, saved lists,
  print/PDF, fair-price checker, rent increase calculator, developer pages.
- Strict honesty: no forecasts, no scores, no verdicts.

### What we lack (found today)
| Gap | Evidence |
| --- | --- |
| Nearby chips run off the right edge of the phone screen on building pages | Screenshot of /building/princess-tower at Pixel 7 size |
| Every page is rendered fresh (`cache-control: no-store`), about 1 to 1.5 s before the first byte on a 1 vCPU VPS | `curl -I`; language comes from a cookie in `web/lib/lang.ts`, which makes all pages dynamic |
| Arabic has no own URLs, so Google cannot index it and there is no hreflang | `sitemap.xml` has no hreflang; Arabic is a cookie |
| No own domain: `sslip.io` looks untrusted and will never rank | Live URL |
| The asking-price check is a separate tool, not on the building page | `BuildingDetail.tsx` has no fair-price form |
| No WhatsApp share (the main way links travel in Dubai) | No share button in components |
| Buying cost misses trustee, title deed, VAT on agent fee, bank processing, valuation, Oqood (off-plan) | `web/lib/costs.ts` upfront = down + 4% + mortgage reg + agent |
| Map page asks the same "what are you looking for" question the home page already asked | Map welcome modal vs home intents |
| Some nearby names are weak ("Park" with no name, JVC nearest school looked wrong) | Building page, memory notes |
| VPS: 176 of 211 new positions not live, no nightly backup confirmed, SSH lockdown and password rotation open | Project memory, 5 Dec |
| About 2,000 real towers still without a map position | Placement notes, 30 Nov |
| Most rents not linked to a single tower | Placement and rent gaps report |
| PR 167 adds an "Ask" chat; the agreed do-not list says no chatbot | Open PR list. Owner decision |

---

## 3. Briefs

Each brief is self-contained. A worker reads `docs/PROJECT-BRIEF.md`, `CLAUDE.md`, then only its brief and
the files the brief names.

### A. Foundations

#### A1. VPS safety (S, ops) — owner's PC session runs it
- **Goal:** the live site can be rebuilt after any failure, and nobody else can get in.
- **Why:** the VPS is the only copy that serves users.
- **Files:** `deploy/scripts/backup.sh`, `deploy/scripts/harden-ssh.sh`, `docs/vps-runbook.md`.
- **Steps:** 1) Add a nightly cron for `backup.sh` keeping 7 daily copies on the VPS and copy one weekly to the
  owner's PC. 2) Run `harden-ssh.sh` (key-only login) after confirming the owner's key works. 3) Rotate the
  `dpi_push` password and store it only in the env file. 4) Write each step into the runbook.
- **Done when:** a test restore of last night's backup into a scratch database shows the same row counts as
  `deploy/scripts/counts.sh`.
- **Don't:** run `docker compose down -v`; print passwords in output.

#### A2. Put the 211 new positions live (S, ops)
- **Goal:** all positions merged in PR 166 show on the live map.
- **Steps:** on the VPS run `dpi.sh place-buildings --communities ""` (no OSM file, no nominatim), then
  `dpi.sh compute-metrics`. Check `/api/buildings` count before and after.
- **Done when:** the count of placed buildings rises by about 176 and Estrella By Nexus / Courtyard One are
  still held back.

#### A3. Fix nearby chips overflowing on phones (S)
- **Goal:** the "Nearest places" list fits a 360 px wide screen.
- **Files:** `web/components/FacilityChips.tsx` (and `KeyDistances.tsx` if it shares the layout).
- **Steps:** give the chip container `min-w-0`, let long names wrap or truncate with `truncate` plus a title
  attribute, make each chip `w-full` on small screens.
- **Done when:** a Playwright screenshot at 360 x 800 of `/building/princess-tower` shows no horizontal
  scroll (`document.documentElement.scrollWidth <= innerWidth`). Add that check to a test if a Playwright
  test exists, otherwise attach the screenshot to the PR.

#### A4. Arabic on its own URLs, then cache pages (M)
- **Goal:** Arabic pages live at `/ar/...`, Google can index both languages, and pages are served from cache.
- **Why:** faster on phones, Arabic search traffic, less load on the 1 vCPU VPS. Data only changes on import.
- **Files:** `web/lib/lang.ts`, `web/app/layout.tsx`, `web/middleware.ts` (new), `web/lib/sitemap.ts`,
  `web/lib/seo.ts`, the language switch in `SiteHeader.tsx` / `MobileNav.tsx`.
- **Steps:** 1) Middleware rewrites `/ar/<path>` to `<path>` with a request header `x-lang: ar`.
  2) `getServerLang()` reads that header instead of the cookie. 3) Language switch links to the other URL.
  4) Add `alternates.languages` (en, ar, x-default) in page metadata and hreflang in the sitemap.
  5) Add `export const revalidate = 86400` to building, community, villa and developer pages; after each data
  import, `deploy.sh` calls a revalidate route (protected by a secret env var) or simply restarts web.
  6) Keep pages that read search params (map, compare) dynamic.
- **Done when:** `curl -I /building/princess-tower` shows a cacheable response on the second hit, `/ar/building/princess-tower`
  renders Arabic with `dir="rtl"`, the sitemap lists both URLs with hreflang, `npm run typecheck && npm test && npm run build` pass.
- **Don't:** change map code; drop the cookie before the URL version works (keep the cookie as a fallback redirect).

#### A5. Measure, privately (S) — needs owner OK
- **Goal:** know which pages people use, without cookies or personal data.
- **Steps:** self-host Umami or GoatCounter in `deploy/docker-compose.yml` (free), no IP storage, add one
  script tag. Add Google Search Console and Bing Webmaster (free) and submit the sitemap once a domain exists.
- **Done when:** a visit to the home page shows in the dashboard; privacy note added to /how-it-works.

### B. The building check (our selling point)

#### B1. Asking-price box on every building page (M)
- **Goal:** on a building page, a person types bedrooms, size and asking price and sees where it falls
  among this building's registered sales, without leaving the page.
- **Why:** this is the number one question, and today it is a separate tool.
- **Files:** `web/components/FairPriceForm.tsx` (reuse), `web/components/BuildingDetail.tsx`,
  `web/app/api/fair-price/route.ts`, `web/lib/fairPrice.ts`.
- **Steps:** render a compact FairPriceForm with the building pre-filled, placed right after "At a glance".
  Show: typical price range (25th to 75th percentile), where the asking price sits ("above 8 of 10 sales in
  12 months"), the sample size, and the evidence badge. Keep the disclaimer.
- **Done when:** on `/building/damac-heights` a 1 bed, 750 sq ft, AED 1,200,000 entry shows a placement
  sentence and sample size; with fewer than 5 sales it says the evidence is too thin instead of a result.
- **Don't:** say "good deal", "overpriced" or any verdict word. Only position and counts.

#### B2. Full buying cost (S)
- **Goal:** "cash you need on day one" includes all standard fees, each an editable, labelled assumption.
- **Files:** `web/config/costs.ts`, `web/lib/costs.ts`, `web/lib/costs.test.ts`, `MonthlyCostCalculator.tsx`.
- **Steps:** add trustee fee (AED 2,000 + VAT under AED 500k price, AED 4,000 + VAT above), title deed AED 580,
  VAT 5% on the agent fee, bank processing (default 0.5% of loan, editable), valuation (default AED 3,000),
  and for off-plan: Oqood 4% instead of transfer fee. Each line names its source (DLD fee page for government
  fees; "market practice, change it" for bank and agent).
- **Done when:** unit tests cover a ready cash purchase, a ready mortgage purchase and an off-plan purchase; the
  total on the building page matches the tests.
- **Don't:** state these as official where they are market practice.

#### B3. WhatsApp share card (S)
- **Goal:** one tap sends the building's link with a preview image showing its key numbers.
- **Files:** `web/components/BuildingDetail.tsx`, new `web/components/ShareButton.tsx`,
  `web/app/building/[slug]/opengraph-image.tsx`, `web/lib/ogCard.tsx`.
- **Steps:** a Share button: uses `navigator.share` where available, else a `https://wa.me/?text=` link and a
  copy-link button. Make the OG image show name, area, price per sq ft, median rent, data date and source line.
- **Done when:** pasting a building link into WhatsApp Web shows the card; the button works on Android Chrome and iOS Safari.

#### B4. "Before you sign" summary block (S)
- **Goal:** the first screen of a building page answers five questions in plain words: what homes sell for
  (by bed), what renting costs, what owning costs a month (with the building's service charge), how much cash up
  front, how sure we are.
- **Files:** `web/components/AtAGlance.tsx`, `web/lib/buyChecklist.ts`.
- **Steps:** reorder only; reuse existing figures. Every line ends with "Not available" when missing.
- **Done when:** a phone screenshot shows all five lines above the fold on three buildings (Marina, JVC, Business Bay).

#### B5. Service charge everywhere it exists (M, data)
- **Goal:** more buildings show their own filed service charge instead of an area median or assumption.
- **Files:** `web/lib/serviceCharge.ts`, the service-charge importer in `pipeline/src/dpi/importers/`,
  `docs/service-charges.md`.
- **Steps:** report how many buildings get `building`, `community` and `assumed`. Improve name matching between
  owners-association names and building names (same normaliser as `names.py`), dry run first, list
  unmatched associations with the most units for hand review. Show the budget year history if more than one year.
- **Done when:** the dry run report is in the PR with before/after counts; no building gets a figure from a
  different association.

### C. Renters

#### C1. "Renting here?" block on building pages (S)
- **Goal:** a renter sees what neighbours with the same bedrooms paid in 12 months (median and middle half,
  contract count) and a link to the rent increase calculator pre-filled with this building.
- **Files:** `web/components/BuildingDetail.tsx`, `web/components/RentEvidence.tsx`,
  `web/app/tools/rent-increase/page.tsx` (accept `?building=slug&rooms=n`).
- **Done when:** the link opens the calculator with the building and rooms set; the block says whether the rent
  figure is building, project or community level.
- **Don't:** present our median as the official RERA index. Keep the note that the official figure comes from the
  DLD Rental Index.

#### C2. Renewal letter helper (S)
- **Goal:** after the calculator, a person can copy a short, neutral text listing the facts (current rent,
  allowed increase band per Decree 43 of 2013, notice deadline, sources) to send to a landlord.
- **Files:** `web/components/RentIncreaseForm.tsx`.
- **Done when:** copy button works; text has no legal advice wording; disclaimer present.

### D. Coverage and data quality (alongside everything)

#### D1. Keep placing towers (L, ongoing)
- Follow `docs/placement-and-rent-gaps.md` and the routes table in project memory: Google lookup batches and
  2GIS in the owner's browser give the best yield; Nominatim and off-plan master pins do not. Every manual
  position goes through `dpi import-positions` dry run first. Approximate pins stay labelled.

#### D2. Link more rents to towers (M, data)
- Profile the DLD Units file (`dpi profile`) and test unit-to-building joins on the launch areas with a backtest
  like `docs/matching-test.md`. Ship only if the backtest is at least as good as today's 87.7% right.

#### D3. Completion year and floors from official files (M, data)
- Use the DLD buildings file (floors 93% filled) and the Municipality summary (completion date for about 19k
  towers by parcel). Show "Completed: 2014 (Dubai Municipality)" only where one exact parcel match exists.
  Never mix `floors` and `bld_levels` silently (see findings note of 27 Nov).

#### D4. Monthly data refresh routine (S, docs + script)
- One script on the VPS that imports the newest DLD sales and rents, re-runs matching, metrics and placement,
  then refreshes cached pages. The home page "data as of" date proves it ran. Written into `docs/vps-runbook.md`.

#### D5. Nearby quality pass (S)
- List buildings where the nearest school, park or metro is unnamed, rounded (≈) or more than 3 km away; fix the
  data source match or hide the unnamed item. Check the JVC school case first.

### E. Growth on zero budget

#### E1. Own domain (owner decision, about AED 40 a year)
- The only paid item recommended. Without it, search engines and people will not trust the site. Pick a short
  .com or .ae name; Caddy issues the certificate for free.

#### E2. Search pages people already type (M)
- People search "<building> service charge", "<building> rent", "<community> price per sq ft". Make sure the
  building page title and description carry those words, add FAQ structured data built only from our own
  figures, and add a monthly "Dubai rents and prices by building" page generated from data (no opinions).

#### E3. Estate agents as the first users (S, no code)
- The owner's own agents send building links to clients instead of screenshots. Collect their questions every week:
  that is the cheapest user research available.

#### E4. Monthly fact posts (no code)
- One factual post a month from our own data (for example "10 buildings where 1-bed rents moved most this
  quarter, DLD Ejari data"), linked to building pages, on LinkedIn, X and r/dubai. No predictions, no advice.

### F. Polish list (small details)
Pick any, one small PR each.
- First 30 seconds: home shows search first; drop the map's welcome modal when the visitor came from the home
  page (it repeats the same question).
- Every empty state says what is missing and why ("No sales in 12 months: DLD has no registered sale here").
- Loading: skeletons match final layout so nothing jumps; map loads after the page text.
- Numbers: same format everywhere (AED 1.25M, AED 102K/yr, 1,562/sq ft); sq ft and sq m switch remembered.
- Tap targets at least 44 px; sticky bottom bar on building pages with Save, Share, Compare.
- Back button returns to the same map view and scroll position.
- Arabic: native review of wording, Arabic digits off by default, numbers stay left to right.
- Every figure tap opens "About this number" (source, date, sample size, method) — reuse `AboutNumbers.tsx`.
- 404 for a building suggests close name matches.
- Print/PDF version fits two A4 pages with the source block on each page.
- Keep the first-load JavaScript of building pages under about 150 kB; check with `npm run build` output.

---

## 4. Order of work (by impact and scope)
1. A2, A3 (quick wins live today), A1 (safety).
2. B1, B2, B3, B4 (the selling point).
3. A4 (speed and Arabic search), E1 once the owner picks a domain, A5.
4. C1, C2 (renters).
5. B5, D3, D5 (data quality the user can see).
6. E2, E3, E4 (growth).
7. D1, D2, D4 run in parallel throughout. F items fill gaps.

## 5. Decisions only the owner can make
1. Own domain and app name (about AED 40 a year).
2. PR 167 "Ask" chat: it uses prepared answers, but the agreed do-not list says no chatbot. Keep it closed, or
   allow it as a fixed-question helper?
3. Privacy-friendly visit counting (A5): yes or no.
4. Should building pages carry a credit or contact for the site operator? (Leads were planned for later.)

## 6. Sources (web research, 5 Dec 2026)
- DXBinteract vs Property Monitor vs REIDIN, 2026: https://realestateclubdubai.com/blog/investment/dxbinteract-property-monitor-reidin-dubai-data-platforms-compared-2026
- Bayut Sales and Rental History (login, Jul 2026): https://mena.entrepreneur.com/business-news/bayut-strengthens-market-intelligence-offering-with-new-sales-and-rental-history-features
- Bayut TruEstimate use: https://mena.entrepreneur.com/news-and-trends/50-of-dubais-property-buyers-currently-use-bayuts/493729
- Dubai REST features: https://www.bayut.com/mybayut/dlds-dubai-rest-app
- Hidden buying costs: https://focus.hidubai.com/hidden-real-estate-costs-first-time-buyers-in-dubai-dont-see-until-its-too-late
- Property Finder Data Guru: https://www.rprealtyplus.com/international/property-finder-launches-data-guru-for-home-buyers-111729.html
- DLD Rental Index: https://dubailand.gov.ae/en/eservices/rental-index-overview/

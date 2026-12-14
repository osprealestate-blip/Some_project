# Buyer handover: Dubai building intelligence

Written 14 Dec 2026. Audience: a technical buyer or CEO's engineer who wants to run this without us.
Figures marked **(estimate)** are not from an invoice. Nothing here contains a secret; secrets are listed by name only.
A paste-ready summary is in `docs/HANDOVER-summary.md`.

## 1. What it is
A free website that shows Dubai property building by building from official open data: registered sale prices,
real rent contracts, the filed service charge, gross yield (labelled estimate), evidence strength, and nearby places
(straight-line distances, labelled). English and Arabic (RTL). No accounts, no listings, no unit-level or personal data.
Selling line: "Check the building before you sign."

Live today: a single small VPS (see section 5). Rules the product keeps: every number shows source and date;
estimates carry "Estimate based on DLD data. Not a valuation or financial advice."; no scraping of portals or agencies.

## 2. The code (one repo, `Some_project`)
| Folder | What | Stack |
| --- | --- | --- |
| `web/` | The website and map (home, building pages, community pages, compare, fair-price checker, rent calculators, Before-you-sign block, "check my property" lead form) | Next.js 15, TypeScript, Tailwind 4, MapLibre GL, `pg` |
| `pipeline/` | The `dpi` command line: imports DLD files, matches names to buildings, places buildings on the map, computes figures | Python, pytest |
| `db/migrations/` | Plain SQL, 0001 to 0019, PostgreSQL + PostGIS | applied once on first database start, or `dpi migrate` |
| `deploy/` | Production stack: `docker-compose.yml` (db, web, caddy, optional routing), `Caddyfile`, `.env.example`, scripts (`deploy.sh`, `backup.sh`, `bootstrap.sh`, `counts.sh`, `dpi.sh`, role scripts) | Docker, Caddy (automatic HTTPS) |
| `data/own`, `db/seeds/` | Our own hand-checked positions and type overrides (market fields only) | CSV |
| `docs/` | Runbooks and decisions. Start with `PROJECT-BRIEF.md`, `vps-runbook.md`, `runbook.md`, `data-refresh-and-domain.md` | |

Checks (also run by GitHub Actions CI on every PR): `cd web && npm ci && npm run typecheck && npm test && npm run build`;
`cd pipeline && pip install -e '.[dev]' && pytest`.

## 3. The data pipeline, step by step
Every step is safe to re-run (rows key on the DLD reference). Full commands: `docs/runbook.md`.
1. **Inputs (free, public):** DLD Transactions and Rent Contracts (Dubai Pulse), DLD Buildings and Land Registry,
   DLD Owners Association Service Charges, KHDA schools, DHA Sheryan facilities, Dubai Municipality community
   boundaries, OpenStreetMap buildings and places. Raw files live in `data/raw/` and are never committed.
2. `dpi migrate`, `dpi load-communities` (boundaries, once).
3. `dpi import-dld --kind sale|rent --source-date YYYY-MM-DD <file>` for each part file. Personal columns are never read.
4. `dpi match-buildings`: one building per project/name per community, aliases, rents linked to buildings where the
   evidence allows (otherwise estimated at project level and labelled).
5. `dpi place-buildings`: map position from OSM outlines, hand positions in `db/seeds/manual_positions.csv`, and
   lower-confidence sources; each building records how it was placed. Unplaced buildings still have pages.
6. `dpi classify-buildings`, `dpi import-service-charges`, `dpi load-pois`, `dpi fetch-landmarks`, `dpi import-plot-facts`.
7. `dpi compute-metrics`: 12-month medians, year-on-year, gross yield, community series. Re-run after every import.
8. Restart the web container (`deploy/scripts/deploy.sh`) so the 1-hour caches pick up the new figures.
Counts before and after: `deploy/scripts/counts.sh`.

## 4. How data updates, and the current freshness
**Monthly refresh (about 1 to 2 hours of attended work):** download the full Transactions and Rent Contracts CSVs from
Dubai Pulse, import each part with `--source-date` = download date, run `match-buildings`, `place-buildings`,
`compute-metrics`, redeploy. Detailed steps: `docs/data-refresh-and-domain.md`. Service charges, schools and facilities change
yearly or less; refresh them when DLD/KHDA/DHA publish a new file.

**Where the data stands today: sales and rents run to 26 Nov 2026. The refresh past that date has NOT been done and is
blocked:** no newer Transactions or Rent Contracts export exists in the project files (the files dated 27 Nov are the DLD
building list and land registry, not sales or rents). It needs someone to download the new exports from Dubai Pulse (free,
about 10 minutes) and run the steps above. Until then the site is honest about its age: every page says "Data up to 26 Nov 2026".

**Date display check (14 Dec 2026, live site):** the footer, homepage, Burj Khalifa building page and community pages all show
"Data up to 26 Nov 2026" (one value, `max(period_end)` from the figures tables, formatted by `day()`). Two other 27 Nov dates
exist and are different things, not errors: the page's building-type label says "label set 27 Nov 2026" (the DLD buildings file
it came from), and the raw `source_date` of the figures is 27 Nov (the day the export was downloaded). To avoid any look of
a mismatch, the label wording could be changed to "building list from DLD, 27 Nov 2026"; not changed in this PR.

## 5. Monthly running cost
| Item | Cost | Basis |
| --- | --- | --- |
| VPS: Hostinger KVM 1 (1 vCPU, 4 GB RAM, 50 GB disk) | about USD 5 to 10 a month, about AED 20 to 40 **(estimate; confirm on the invoice, introductory prices rise on renewal)** | Hostinger public pricing; no invoice in the repo |
| Domain | about AED 40 a year, about AED 3 a month **(estimate)** | A `.com` at cost; not bought yet, the site runs on a free `sslip.io` address |
| HTTPS certificate | free (Let's Encrypt via Caddy) | |
| Map tiles | free (OpenFreeMap, OpenStreetMap data) | attribution required |
| Routing | not used (straight-line distances only) | |
| Third-party APIs, AI, SMS, email | none | nothing in the code calls a paid API |
| GitHub, CI | free tier | |
| **Total** | **about AED 25 to 45 a month (estimate)** | |
| Labour | about 2 to 4 hours a month for refresh and checks **(estimate)** | the real cost |

Not included: a paid WhatsApp or CRM service for leads, a bigger server if traffic grows (the 4 GB plan is sized for early traffic;
Postgres is capped at 1.5 GB and the web app at 1 GB), and any legal review.

## 6. What a buyer needs to run it without us
**Accounts:** a GitHub account (the repo transfers), a VPS provider (any Linux box with 4 GB RAM; Docker installed by
`bootstrap.sh`), a domain registrar and DNS, optionally Google Search Console. A Dubai Pulse download needs no sign-in for the files used.
Vercel and Supabase are legacy fallbacks and are not needed.

**Secrets and settings, by name only (set in `deploy/.env` on the server, never in git):**
`SITE_HOST`, `SITE_NAME`, `DB_PASSWORD`, `WEB_DB_PASSWORD`, `LEADS_DB_PASSWORD`, `WHATSAPP_NUMBER`, `ROUTING_ENABLED`,
`DB_CACHE_SECONDS`. Pipeline: `DATABASE_URL`. SSH key for the `deploy` user. The password rotation of the push role is
still open (see gaps).

**To bring it up from scratch:** run `deploy/scripts/bootstrap.sh`, copy `.env.example` to `.env` and fill it, `docker compose up -d --build`
in `deploy/`, restore the database from a backup dump (`pg_restore`, see `docs/vps-runbook.md`) or rebuild it by running section 3
(needs the raw DLD files; a rebuild takes hours). **A buyer should take a fresh database dump at handover**, since the raw files
are not in git.

**Leads:** the "check my property" form writes to the `leads` table (migration 0019) through an insert-only database login.
The consent text and WhatsApp number are configuration, so ownership of the leads follows whoever holds the database and number.
Handover must include a decision on who owns past leads and a data-protection review (the form stores personal details).

**Licences and data terms:**
- DLD / Dubai Pulse open data: attribution required, keep the source line on every figure. The service-charge dataset's portal
  page says "Not Specified" and links a draft Open Data Licence; the owner accepted it on 22 Nov 2026. A buyer should confirm terms
  for commercial use with DLD / Dubai Data before relying on it.
- OpenStreetMap: ODbL, attribution "© OpenStreetMap contributors" on every map. OpenFreeMap tiles: keep their attribution.
- Dubai Municipality community boundaries: attribution; Dubai Government open data licence.
- Photos: only Wikimedia Commons / Mapillary (free licence, credit shown), our own, or map snapshots.
- 2GIS and Google Maps lookups were used only to find coordinates by hand; their data is not republished. Treat that as a risk to confirm.
- Our private "Green List" workbooks contain owner personal data and are **not** part of the product or the handover; only market
  columns were ever used and none are published.
- Never scrape Property Finder, Bayut, agencies or developers.

## 7. Known gaps and honest limits
- Sales and rents end 26 Nov 2026 (section 4).
- About 1,515 of 4,990 buildings with figures have no confirmed map position (counts as of 10 Dec 2026; some are off-plan).
  Counts on the homepage, map legend and communities lists still need to be reconciled on screen.
- Rents are linked to a building only where the evidence allows; many rents are shown at project level, labelled.
- Yield is gross and an estimate; service charge is the building's filed figure where matched, otherwise a labelled community median or assumption.
- Some OSM place matches are wrong (for example the nearest school in JVC), and place categories need a cleanup.
- Arabic is machine-assisted and not natively reviewed.
- Open operations items: nightly backup cron and off-server copy, SSH key-only lockdown, rotation of the legacy `dpi_push` password,
  own domain, WhatsApp number (unset, so the button is hidden), applying migration 0019 and the leads role on the server.
- No accuracy claim is made for rent placement or yields beyond the back-test shown in `dpi rent-backtest`; no formal accuracy study exists.
- No staging environment; deploys go straight to the one server.

## 8. Not built on purpose
AI forecasts or price predictions; an opaque score ("Investor Score"); a free-text chatbot (an estimate for a data-only version
exists but nothing is built); accounts, logins and alerts; listing feeds or scraped asking prices; unit-level data;
short-term rental data; demographics or nationality labels of buildings; school rankings of our own; Walk Score; flood or fire data;
tenant, vacancy or tour-request features; copying photos from portals; conflict or security commentary.

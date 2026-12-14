# Dubai building intelligence: handover summary (14 Dec 2026)

**What it is.** A free website showing Dubai property building by building from official open data: registered sale prices,
real rent contracts, the filed service charge, an estimated gross yield, evidence strength and nearby places. English and Arabic.
No accounts, listings or personal data. Every figure shows its source and date.

**Code.** One GitHub repo: Next.js 15 website with a MapLibre map (`web/`), a Python command-line data pipeline (`pipeline/`),
PostgreSQL + PostGIS with plain SQL migrations (`db/`), and a Docker + Caddy production stack for one small server (`deploy/`).
CI runs type checks, tests and the build.

**Data.** Free public sources: Dubai Land Department sales, rents, buildings, land registry and service charges (Dubai Pulse),
KHDA schools, DHA facilities, Dubai Municipality boundaries, OpenStreetMap. The pipeline imports the files, matches names to
buildings, places them on the map, and computes medians and yields. Every step can be re-run safely.

**Updates.** Monthly: download the new DLD sales and rent files, run the import, matching and metrics steps, redeploy
(about 1 to 2 hours). **Current data runs to 26 Nov 2026; the refresh past that date is not done because no newer export was
available to us. It needs one free download from Dubai Pulse.** Pages say "Data up to 26 Nov 2026" everywhere.

**Running cost (estimates).** Server about AED 20 to 40 a month, domain about AED 40 a year, everything else free
(HTTPS, map tiles, hosting of code). No paid APIs. Total about AED 25 to 45 a month plus 2 to 4 hours of upkeep.

**What a buyer needs.** A GitHub account, any Linux server with 4 GB RAM, a domain, a database dump taken at handover
(raw data files are not in git), and the secrets set in the server's `.env` (names only: SITE_HOST, SITE_NAME, DB_PASSWORD,
WEB_DB_PASSWORD, LEADS_DB_PASSWORD, WHATSAPP_NUMBER). Confirm commercial-use terms of the DLD open data with Dubai Data, keep
OpenStreetMap and Dubai Municipality attribution, and decide who owns the lead data and consent wording.

**Honest limits.** Data ends 26 Nov 2026. About 1,500 of 4,990 buildings have no confirmed map position yet. Some rents are
shown at project level, labelled. Yields are gross estimates. Some nearby-place matches and categories need cleanup. Arabic is
not natively reviewed. Backups, SSH lockdown and a password rotation are still on the server to-do list.

**Not built on purpose.** Price forecasts, an opaque score, a free-text chatbot, accounts or alerts, listing feeds, unit-level
or personal data, short-term rent data, demographics, Walk Score, flood or fire data.

Full detail: `docs/HANDOVER.md`.

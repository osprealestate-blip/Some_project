# Data refresh and own domain (plan, 12 Dec 2026)

## A. Refresh sales and rents past 26 Nov 2026

**What exists.** No newer DLD transaction or rent file is in the project files. The files there dated 2026-11-27 are
`buildings_*.csv` (the DLD building list), not sales or rents. So a new export from the user is needed.

**What the user does (about 10 minutes, free).**
1. Dubai Pulse (dubaipulse.gov.ae) → Dubai Land Department → download **Transactions** and **Rent Contracts** (the full
   CSV, all parts). Note the download date (it is in the file name, e.g. `transactions_2026-12-14_…csv`).
2. Put the files in `data/raw/` on the PC (never committed).

**Steps on the PC and VPS** (re-running is safe: rows are keyed on the DLD reference, nothing doubles).
1. Tunnel: `ssh -L 5434:localhost:5432 -i ~/.ssh/id_ed25519 deploy@213.190.4.3`; set
   `DATABASE_URL=postgresql://dpi:<DB_PASSWORD from the server's deploy/.env>@localhost:5434/dpi`.
   Alternatively copy the CSVs to the VPS and run `bash ~/some_project/deploy/scripts/dpi.sh import-dld ...` there.
2. For each part: `dpi import-dld --kind sale --source-date YYYY-MM-DD <file>` and `--kind rent` likewise.
   `--source-date` = the download date.
3. `dpi match-buildings` then `dpi place-buildings` (new sales name new projects), then `dpi compute-metrics`
   (or `bash deploy/scripts/deploy.sh metrics`). Check `bash deploy/scripts/counts.sh` before and after.
4. Restart the web container so the 1-hour caches refresh: `bash deploy/scripts/deploy.sh`.
5. Check: footer, homepage and a building page all show the same "Data up to" date.

**Date display (done in this PR).** The footer on every page now shows `Data up to <d Mon yyyy>` from the newest
`community_summary.period_end`, the same figure the homepage, community and building pages use, formatted by `day()`
("27 Nov 2026"). The school note no longer prints a raw ISO date. Remaining mismatches would come from pages that
format dates themselves; grep for `source_date` outputs not wrapped in `day()` when reviewing.

**Needed from the user:** the new DLD exports (sales and rents) and the go-ahead for the PC session to run the import.

## B. Own domain

Decision is the user's. Nothing here has been bought or changed.

**Registrar options (prices change; check at purchase).** Cloudflare Registrar (at-cost, no markup, free DNS and
WHOIS privacy; `.com` about USD 10 a year), Namecheap or Porkbun (`.com` USD 10 to 15, privacy free), Hostinger
(already the VPS host, so one bill). A `.ae` name costs more and needs UAE-presence rules, so `.com` is the quick option.
About AED 40 a year matches a `.com`.

**Brand name.** The code uses the working name "Dubai building intelligence" (short form "Dubai building intel" in the
phone header). Options for the user to pick from: keep the descriptive name; a short brand like "Bina" or "Tower Check"
(names are suggestions, availability unchecked); or the existing tagline "Check the building before you sign" as the
name. The domain should match the brand. After choosing, set `SITE_NAME` in `deploy/.env` (added in this PR); the
short header text in `SiteHeader.tsx` and the Arabic names in `i18nAr.ts` are the only other places to edit.

**Steps once a domain is bought** (example `example.com`).
1. At the registrar/DNS: `A  @  213.190.4.3` and `A  www  213.190.4.3` (TTL 300; no proxy/orange cloud on Cloudflare
   until HTTPS works, then it is optional).
2. Wait until `dig +short example.com` returns 213.190.4.3.
3. Both names at once on the VPS: in `deploy/.env` set `SITE_HOST=example.com` (and `SITE_NAME=...`). Add to the top of
   `deploy/Caddyfile` so www redirects to the bare domain and the old sslip address keeps working as a redirect:
   ```
   www.example.com, 213-190-4-3.sslip.io {
   	redir https://example.com{uri} permanent
   }
   ```
   (Caddy gets and renews the certificates for every name in the file by itself; ports 80/443 are already open.)
4. `bash ~/some_project/deploy/scripts/deploy.sh` rebuilds with `NEXT_PUBLIC_SITE_URL=https://example.com`, so
   canonical links, Open Graph, `sitemap.xml` and `robots.txt` use the new name (all read `siteUrl()`).
5. Check: `curl -I https://example.com`, view-source canonical on a building page, `/sitemap.xml` host, and the old
   sslip address redirects.
6. Search Console: add the domain, submit `https://example.com/sitemap.xml`.
7. Update the live address in `docs/PROJECT-BRIEF.md` and `docs/vps-runbook.md`.

**Code side (this PR).** The site address was already config-driven (`NEXT_PUBLIC_SITE_URL` from `SITE_HOST`; no
sslip.io string is in `web/`). This PR makes the brand name config-driven too (`NEXT_PUBLIC_SITE_NAME` from
`SITE_NAME`). With nothing set, the site looks and works exactly as before.

**Needed from the user:** the registrar choice and purchase (or approval to use Hostinger), the brand name, and whether
`www` should redirect (recommended). DNS changes need the user or a Remote Control session at the registrar.

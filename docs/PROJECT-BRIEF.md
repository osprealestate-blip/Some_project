# Project brief: read this first

Every worker (any model, any thread) reads this page, then `CLAUDE.md`, then the task brief it was given.
The full plan with step-by-step briefs is `docs/plan/ROADMAP.md`.

## What this is
A free website that shows Dubai property **building by building**, from official open data:
what homes in a building really sold for, what renting there really costs, what owning costs a month,
and how sure we are about each number. No listings, no login, no sales pitch.

Live (VPS, the only target): https://213-190-4-3.sslip.io

## Who it is for, and the question each one brings
| Person | Their question | Where we answer it |
| --- | --- | --- |
| Buyer (first home) | "Is this asking price fair for this building?" | Building page, fair-price checker |
| Investor | "What rent and yield does this building really get, after service charges?" | Building page, /invest, compare |
| Renter (largest group) | "Is my rent or renewal fair? What do neighbours pay?" | Building page rents, rent increase calculator |
| Owner | "What did homes like mine sell for?" | Building page, /own |
| Agent | "Give my client one honest link about this building." | Building page, print/PDF, share link |

## The selling point (one line)
**"Check the building before you sign."** Registered prices, real rents and the real service charge for
every Dubai building, explained in plain words, free, on your phone.

Why people pick us over others:
- DXBinteract is free but built for professionals (dense tables, little explanation).
- Bayut shows sales history only after login and pairs it with listings and an AI estimate.
- Dubai REST (DLD's own app) is official but split across services and not building-first.
- We are the only one that puts price, rent, owning cost with the building's filed service charge,
  evidence strength and nearby places on one plain-language page, with every number sourced and dated.

## Rules (never break these)
1. **Honesty.** Every number shows its source and date. Estimates are labelled and carry:
   "Estimate based on DLD data. Not a valuation or financial advice."
   No invented minutes (straight-line km is labelled straight-line), no invented verdicts
   ("good buy", "best area"), no opaque scores, no forecasts. When data is missing, say "Not available".
2. **Data sources.** DLD / Dubai Data open data, Dubai Municipality, KHDA, DHA, RTA, OpenStreetMap, our own
   data (market fields only). Never scrape Property Finder, Bayut, agencies or developer sites.
3. **Privacy.** No names, phones, IDs or unit-level tenant data. No nationality or demographic labels.
   No conflict or security speculation.
4. **Budget.** Almost zero. Free tools and services only. Anything that costs money is a decision for the owner.
5. **Target.** The VPS stack in `deploy/` is the only target (runbook: `docs/vps-runbook.md`).
   No work on Vercel or Supabase.
6. **Merges.** Open a PR; merge only when the owner writes "merge". Map code changes only when the owner asks.
7. **Design.** Mobile first, minimal, user-friendliness first. English and Arabic (RTL).
8. **Repos.** Commit only to `Some_project`. `osp-crm` is read-only reference.

## Do not build
AI forecasts or price predictions, an opaque score, listing feeds or scraped asking prices, a free-text
a free-text chatbot that writes its own answers (the map's ask box only picks fixed moves and shows our figures,
approved 29 Dec 2026), user accounts, unit-level data, short-term rental data, demographics, school rankings of our own.

## Current order of work (details in `docs/plan/ROADMAP.md`)
1. Foundations: VPS backups and safety, positions re-run, phone layout bug, fast cached pages with Arabic URLs.
2. The building check: asking-price box on every building page, full buying cost, WhatsApp share card.
3. Renters: "my rent vs this building" renewal helper.
4. Coverage: place the remaining towers, more rents linked, completion year, data refresh routine.
5. Growth on zero budget: Search Console, own domain (owner decision), monthly data pages, estate agents as first users.

## How a worker reports
Open one PR per brief, on the branch you were given. In the PR say: what changed, how you checked it
(tests, screenshot on a phone-size screen), and anything you could not verify. Never claim a check you did not run.

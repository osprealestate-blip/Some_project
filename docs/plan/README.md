# How the build is run

**Opus plans, Sonnet builds.** Opus writes and reviews these task sheets. Sonnet (or any session) picks up
one sheet and does it without needing earlier chat history. Each sheet is self-contained: goal, files to
read, steps, checks, and what not to touch.

## Rules for a worker session
0. Read `docs/PROJECT-BRIEF.md` (what this is, the rules, the order of work). Current briefs are in `docs/plan/ROADMAP.md`.
1. Read `CLAUDE.md`, then only the task sheet you were given and the files it lists. Don't read the whole repo.
2. Do the steps in order. If a step's assumption turns out wrong (a column is missing, a file has a different
   shape), stop and write what you found under **Findings** in the sheet. Don't invent a workaround.
3. Run the checks at the bottom. All must pass before you commit.
4. Tick the sheet's status in the table below and commit with the task id in the message (`T1.2: ...`).
5. Never commit raw data files, `.env` or anything with personal data.

## Rules for the planner (Opus)
- Before a milestone starts, write its sheets. After each sheet is done, review the diff and the Findings,
  then adjust the next sheets.
- Keep each sheet small enough for one session: one importer, one page, one calculation.

## Status

| Task | Sheet | Status |
| --- | --- | --- |
| M0 | Setup (PR #1) | Done |
| T1.1 | [Profile the DLD files](M1-T1.1-profile-files.md) | Done (see docs/datasets.md) |
| T1.2 | [Load communities](M1-T1.2-load-communities.md) | Done |
| T1.3 | [Import sales and rents](M1-T1.3-import-sales-rents.md) | Code done, real files pending |
| T1.4 | [Matching test](M1-T1.4-matching-test.md) | Part A done (names to plots, `docs/matching-test.md`); part B footprints to do |
| M2 | Building matching: `dpi match-buildings` (`pipeline/src/dpi/matching/buildings.py`) | Code done, run on real data pending |
| M3 | Map positions `dpi place-buildings`; map opens on the launch areas, building dots coloured by AED/sq ft | Code done, OSM download on the dev PC pending |
| M4 | Building and community pages, search, charts (`web/app/building`, `web/app/community`, `/search`) | Done on synthetic data |
| M5 | Fair-price checker (`/tools/fair-price`, `web/lib/fairPrice.ts`) | Done |
| M6 | Nearby + basic Life Score (`dpi load-pois`, `web/lib/lifeScore.ts`), rent increase calculator (`web/lib/rentIncrease.ts`) | Done |
| M7 | QA and soft launch: real-data run, hand-check of the 3 launch areas, hosting choice | To do. Steps in `docs/runbook.md` |

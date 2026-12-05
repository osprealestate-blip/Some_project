# Building photos and off-plan projects

## Photos
Allowed (CLAUDE.md): free-licence images with credit (Wikimedia Commons, Mapillary), our own photos, or a map snapshot.
Never portals or developer sites. `dpi import-images` rejects those hosts, rows with no author credit and
non-free licences. Every image is stored hidden (`approved = false`) until a person approves it.

Bulk routes (run on the PC, `DATABASE_URL` set, migration 0006 applied with `dpi migrate`):
1. **Commons candidates.** `dpi find-commons-images --limit 100` looks up the busiest buildings and writes
   `data/clean/commons_candidates.csv` (author, licence and file page filled in). Open it, delete rows that do not
   show the building, then `dpi import-images data/clean/commons_candidates.csv --approve`.
2. **Our own photos.** Put the files in a folder with a `manifest.csv` (columns: building, file, title, primary;
   `building` is the page slug). Set `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` in the environment (never in git) and
   create a public Storage bucket `building-images`. Then `dpi import-images manifest.csv --approve`.
   `--dry-run` checks every row without storing or uploading.
3. `dpi approve-images [slug ...]` approves what is pending. `dpi push-public` copies approved images to the hosted
   database (apply 0006 there first).

Mapillary has no manifest finder yet: it needs an API token from the owner.

## Off-plan
`/off-plan` lists towers with 3+ off-plan apartment sales in the last 12 months, from the sales already loaded
(no new source). Developer, status, % built and completion date appear once the DLD Projects file is loaded:
`dpi profile projects_*.csv`, then `dpi import-projects projects_*.csv` (joins by project name; it prints how many
matched and examples that did not). Phase-1 limits: only launch areas are on the hosted database, and towers
with no map position still appear in the list but not on the map.

## Coverage check, 2026-12-05 (what is really available for free)
Checked 219 buildings (the 150 most-traded with exact map positions plus the 100 tallest) against Wikimedia Commons:
- Only about 4% (≈10) have any Commons category named for them, and after looking at the files only **Burj Khalifa**
  is a clean building photo today (a few others have only construction-era shots or skyline photos that show several towers).
- Name-only matches are often wrong (Stax Records, Imperial regalia, a Canadian "Marina Quay West"). The finder now
  keeps a file only when the building's distinctive name words appear in its title or description.
- Most-traded buildings are off-plan towers with approximate positions, so Commons geosearch (100 m) finds nothing for them.
- Mapillary: needs a free app token from the owner; frames are street-level and not tied to a building, so each one
  needs a person's check. Not built.
Conclusion: Commons covers landmarks only. Everything else needs our own photos. Seed row: `docs/photos/commons-verified.csv`
(Burj Khalifa, CC BY-SA 2.0, hotlinked from upload.wikimedia.org at 960 px).

## Own photos on the VPS (no Supabase)
Copy files to `deploy/photos/<building-slug>/<file>.jpg` on the server (`scp`); Caddy serves them at `/photos/...`
with a one-week cache. In the manifest give `url` = `https://<SITE_HOST>/photos/<slug>/<file>.jpg`, source `own`, then
`dpi import-images manifest.csv --approve`. Resize to about 1200 px wide first; the page lazy-loads them.
Buildings with no approved photo show a one-line "No free-licence photo yet" note instead of an empty gap.

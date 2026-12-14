# Nearby places and name clean-up (12 Dec 2026 audit)

Rules, not one-off hacks. Same rules in `pipeline/src/dpi/load/poi_rules.py` and `web/lib/placeNames.ts` (keep in step).

| Audit finding | Rule |
| --- | --- |
| Nearest park "Park", school "School" | A name that only says the kind of place is not a place name: dropped. Unnamed OSM parks, beaches, shops, schools and clinics are no longer loaded (they used to be named "Park"/"Beach"). |
| School "Icademy" | Small rule `NOT_A_SCHOOL` (coding/tuition centres). Add more words there if others show up. |
| Jewellery, telehealth under Health | Health rows must be a place of care: the DHA category or name needs a health word, and jeweller/gold/diamond/telehealth/virtual/online names are dropped. |
| Victory Heights twice, Dubai Mall twice | Same name and kind (school, hospital, mall, park, beach, metro, tram) within 2-2.5 km is one place; the exact position wins over KHDA's rounded one and lends it its rating. The page also shows such a place once, nearest. |
| JVC nearest school looks wrong | "Nearest school" on the building page prefers an exactly placed school; a KHDA school with a position rounded to about 1 km is used only when no exact one exists, and is labelled "position approximate". |
| "Tfg", "Wharf Ii", "springs-phase-2" | `tidy_name`: all-caps acronyms without vowels (TFG), roman numerals (II), slug-style names and shouted names are fixed. Applied when matching, in villa-cluster import, and on stored names by `dpi tidy-names`. URLs (slugs) never change. |
| "JOHANNESBURG" area on the communities map | Not in `dubai_communities.geojson`. It comes from `buildings.master_community`, drawn by `/api/master-areas`. The map now draws an area only with 2+ placed buildings and tidies shouted names. See the query below to find the source. |

## Run on the VPS (after deploy), in this order
```
dpi clean-pois            # dry run: prints counts per reason
dpi clean-pois --apply    # sets active = false (never deletes) and tidies names; repeat-safe
dpi tidy-names            # dry run
dpi tidy-names --apply
```
A fresh `dpi load-pois` already applies the rules while reading; run `dpi clean-pois --apply` after it to remove duplicates across sources.
The website filters generic/mislabelled rows itself, so the listing is already clean once deployed, before any of the above.

## Find where "Johannesburg" comes from
```sql
select slug, name_en, master_community, master_community_source, community_id, geom is not null as placed
  from buildings where master_community ilike '%johannesburg%';
```
If it is one or two towers with a wrong master (a typo in a Green List or lookup sheet, or an official-area fallback), fix the source
row, then re-run `dpi group-complexes --apply`. Also worth a look: `select master_community, count(*), count(geom) from buildings
group by 1 having count(geom) < 2 order by 2 desc;` lists other masters that are not really areas.

## Needs a manual decision
- Whether unnamed beaches should come back as "Beach" (now skipped, like parks).
- Which Sheryan categories are really care (check the dry-run count of dropped health rows before `--apply`).
- "Vi" and "Xi" are not turned into roman numerals (ambiguous with real words).
- The counts of rows removed or renamed need the live database; the dry runs print them.

## Display-time tidy (14 Dec 2026)
The 12 Dec rules fixed stored names only after `dpi tidy-names --apply` is run on the VPS. Building names are now also tidied when
read (`web/lib/db.ts`, map list in `queries.ts`), so "springs-phase-2", "Wharf Ii" and "Tfg" show as "Springs Phase 2", "Wharf II" and "TFG"
on every page, search and map list even before that run. The web rule now has the same no-vowel initials rule as the pipeline.
Stored names and URLs are unchanged. Community names are not tidied this way (a real name such as "DIFC" must stay as it is).

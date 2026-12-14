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
| "JOHANNESBURG" on the map | Not our data and not `buildings.master_community`. It is a name label of an islet of The World islands in the OpenFreeMap basemap (OpenStreetMap `place=island`). The map now hides basemap island names inside The World's box (`web/lib/hideIslandLabels.ts`); Palm Jumeirah and other island labels stay. (An earlier version of this page blamed `master_community`; the `/api/master-areas` tidy for that is still useful but was not the cause.) |
| Real clinics removed ("Gold Trust Medical Center", "Black Diamond Dental Clinic") | The shop words gold, diamond and jewellery drop a health row only when the name has no care word (clinic, medical, dental, hospital, pharmacy, diagnostic, laboratory, physio, healthcare). Telehealth, virtual and online names are always dropped. |
| "Kinderopvang smallsteps leidsche rijn" 2 km from Binghatti Venus | Cause: OpenStreetMap node 5505788221 (amenity=school) sits in JVC but carries a Dutch name and Dutch postcode (3452 CZ), wrong source data. Fixed three ways: the OSM reader skips objects tagged with another country or a Dutch-style postcode and that node id; `clean-pois` switches off the node and foreign-language daycare words; the website filters the same words. |
| Victory Heights school twice | Two sources spell the name differently ("Primary", "- Dubai"), so the exact-name rule missed it. Schools, hospitals, malls and parks are now compared by a core name without filler words (school, primary, secondary, nursery, the, international, trailing Dubai). |
| "Hospital" that is a medical centre | The nearest-hospital chip, map pin and Compare row are labelled from the name: Hospital, Clinic or Medical centre. |
| Net yield 4.8% vs 5.1% | Not an error: the building block shows the median across bedroom types, the calculator shows the bedroom type picked (the busiest, e.g. 3 beds). The calculator now names the bedroom type and says so. |
| `tidy-names` made names worse ("L.L.C", "NAVITAS (E)", "DAMAC") | Known acronyms (DAMAC, DIFC, JVC, LLC ...), words with a full stop, one-letter words and words with digits keep capitals when a shouted name is tidied. Originals are saved to `name_tidy_log` (migration 0020) on `--apply`; `dpi tidy-names --undo` (dry run) and `--undo --apply` put them back. |

## Run on the VPS (after deploy), in this order
```
dpi clean-pois            # dry run: prints counts per reason
dpi clean-pois --apply    # sets active = false (never deletes) and tidies names; repeat-safe
dpi tidy-names            # dry run
dpi tidy-names --apply    # saves each original name first
dpi tidy-names --undo     # dry run of the undo; add --apply to put the originals back
```
A fresh `dpi load-pois` already applies the rules while reading; run `dpi clean-pois --apply` after it to remove duplicates across sources.
The website filters generic/mislabelled rows itself, so the listing is already clean once deployed, before any of the above.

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

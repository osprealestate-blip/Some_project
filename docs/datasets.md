# Datasets

Column names, row counts and join checks below come from the files the owner supplied on 4 Nov 2026
(Dubai Pulse downloads in `io2`, plus the "Special 2025" workbooks). Raw files are never committed.
Sample values are left out of this document on purpose.

## Summary (T1.1 findings)

- **Floors are available.** The Units file has `floor`, `unit_number`, `actual_area`, `rooms_en` and a parent
  building for every unit. Floor is filled for 98% of units in Dubai Marina, 100% in JVC and 97% in Business Bay,
  so the floor-band view is possible.
- **Sales link to units through the project.** Sales have `project_number`, which matches `projects.project_number`
  and then `units.project_id`. This works for 65% of Marina sales, 93% of JVC and 92% of Business Bay. Sales
  have no unit id and no land number, so the rest must be matched by building name.
- **Building names are always there for sales in the launch areas** (`building_name_en`: 100% Marina,
  93% JVC, 100% Business Bay), but names are messy (257 distinct in Marina sales vs 455 rows in the buildings table).
- **Rent contracts have no building name.** Only `project_name_en` and `master_project_en`, so rents can be shown
  per project, not per tower, unless a project is a single tower.
- **No file has coordinates for buildings or plots.** Buildings, Land Registry and Units carry `land_number` and
  `parcel_id` but no latitude, longitude or polygon. Putting buildings on the map still needs a footprint source
  (OpenStreetMap by name, or a Dubai Municipality dataset; Dubai Pulse lists a `dsc_buildings` dataset, not yet checked).
  This is the main risk for the matching test (T1.4).
- **Service charge index and GTFS are not in the folder.** Still open.

## Files received (io2)

| File | Rows | Use | Notes |
| --- | --- | --- | --- |
| `transactions_2026-11-02_17-44-57_000{1,2}.csv` | 1,811,462 | Sales, mortgages, gifts | Newest export. Dates 1966 to 30 Oct 2026. `transaction_id` unique. 1,385,240 are sales. Older exports of 19 and 23 Oct are superseded. |
| `rent_contracts_2026-10-19_17-59-02_00{01..10}.csv` | about 9.7 million | Ejari rent contracts | Ten parts. Start dates run from 2001 to the year 2204, so bad dates must be cleaned. |
| `rent_contracts_2026-11-02_17-58-09_000{1,2}.csv` | 1,940,578 | Newer rent export | Only 2 parts and each part spans all years, so this looks like a partial download. Confirm before using. |
| `units_2026-11-02_18-43-39_000{1,2,3}.csv` | 2,385,379 | Floors, unit numbers, sizes | `property_id` unique. |
| `buildings_2026-11-02_17-41-49_0001.csv` | 259,061 | Building facts | `floors` filled for 85%, `built_up_area` 92%, `car_parks` 90%; `elevators` and `flats` under 3%. |
| `land_registry_2026-10-19_17-45-39_0001.csv` | about 265,000 | Plots | Has `land_number`, `parcel_id`, `is_free_hold`. No geometry. |
| `projects_2026-07-06_16-25-21_0001.csv` | 3,039 | Developers, status, completion | Older than the others (6 Jul). `percent_completed` 99.8% filled, `completion_date` 61%. Statuses: 1,469 finished, 865 active, 459 not started, 232 pending. |
| `school_search_2026-10-25_*.csv` | n/a | KHDA schools | Columns `name_eng`, `curriculumen`, `overallperformanceen`, `latitude`, `longitude`. Many positions rounded to 2 decimals (about 1 km) and some junk (90/90, 0); rounded ones are marked approximate. |
| `sheryan_facility_detail_2026-02-01_*.csv` | n/a | Health facilities | Columns `facilitynameenglish`, `facilitycategorynameenglish`, `xcoordinate`, `ycoordinate`, plus a status (`FAC_CAN` = cancelled, skipped). Some positions rounded to 2 decimals. |
| `residential_sale_index_*.csv` | n/a | Price index | Same data as the file in osp-crm. |
| `bus_routes_*.csv` | n/a | Bus stops | Names and numbers only, no coordinates. |
| `offices_*.csv/.xlsx` | n/a | Real estate offices | Agent verification (Phase 2). |
| `Economic_Indicators_*.xlsx`, `Total_Stock_of_FDI_*.xlsx`, `Real_Estate_Transactions_-_Emirate_of_Dubai_*.csv`, `workforce_*`, `household_expenditure_*` | n/a | Market context | Background and charts only. |
| `adinteract-*.csv` | n/a | Sales by project (date, community, layout, area, price) | Looks like an export from a third-party tool. Check where it came from and its terms before any public use. |

Duplicates to ignore: files ending `(1)`, `(2)`, `(3)` are byte-identical copies of the matching file (checked for
transactions, buildings and schools).

## Files not to use

These contain personal data or are outside the plan (section 5.7): `sheryan_professional_detail_*` (named health
professionals), `mrhe_land_grants_*` (birth dates), the divorce statistics workbooks, `valuator_licensing_*` (named
people), `session_agendas_*` and the court case counts, `map_requests_*` (not useful for the app).
`pms_pav_cariageway_centerlines_*.kml` is a road centreline file and may help routing later.

## Special 2025 workbooks (the Green List)

About 80 Excel files, one per community, each with a "Before April" sheet and an "April to Dec" sheet (or a single
sheet in the 2024 files). Columns include building name, project, master project, unit number, size, property type,
beds, transaction amount, municipality and land numbers, **and also** owner name, phone numbers, passport and
Emirates ID numbers, birth dates and nationality.

- Only the market columns may ever be used: date, price, size, beds, project, building, unit number.
- The personal columns must never leave internal use. Nothing was copied out of these files; only column names were read.
- Unit number plus building plus size here can fill gaps in the public Units file, but the Units file already has
  floor and unit number for most units, so these files are optional for the app.

## Linking keys

| From | To | Key | Match rate (Marina / JVC / Business Bay) |
| --- | --- | --- | --- |
| Sale | Project | `project_number` to `projects.project_number` | 65% / 93% / 92% of sales have a number; 98 to 100% of those are found |
| Project | Units | `projects.project_id` to `units.project_id` | 62% / 83% / 81% of units have a project |
| Unit | Building | `units.parent_property_id` to `buildings.property_id` | 98% / 100% / 95% |
| Building, Unit | Plot | `land_number` | 100% of units and buildings |
| Sale | Building | `building_name_en`, then fuzzy name match | names always present, spelling varies |
| Sale | Plot | `building_name_en` → Green List `BuildingNameEn` → `LandNumber` | 97% / 86% / 89% of sales (see `docs/matching-test.md`) |

The buildings file has no building name column, so the Green List name-to-land link is the main bridge.

## Community names (DLD area to Dubai Municipality community)

Sales and rents carry DLD's `area_name_en`, which often spells the Dubai Municipality community differently
("Palm Jumeirah" for Nakhlat Jumeira, "Al Warsan First" for Warsan First, "Al Goze Third" for Al Qouz Third,
"Um Suqaim First" for Umm Suqeim First). `DLD_AREA_ALIASES` in `pipeline/src/dpi/names.py` lists these one-to-one
renames. Checked on 7 Nov 2026 against the 2 Nov exports (counts are all rows, before cleaning rules):

| | Rows | No community before | No community after |
| --- | --- | --- | --- |
| Sales | 1,385,240 | 295,083 (21.3%) | 19,411 (1.4%) |
| Rent contracts (2 Nov export) | 1,940,578 | 570,671 (29.4%) | 46,155 (2.4%) |

Dubai Marina, JVC and Business Bay were already fully matched and are unchanged.

Left unmatched on purpose, because the name could be more than one community or there is no polygon for it:
`AL QUSAIS` (about 28,900 rents; Al Qusais First, Second or Third), `Madinat Hind 1-4` (DAMAC Hills 2, about
12,600 sales; no Dubai Municipality polygon in the bundled file), `Al Twar Fourth/Fifth`, `Al Mizhar Third/Fourth`,
`Ghadeer Al tair`, and bare `Jabal Ali`, `Nad Al Shiba`, `Um Suqaim`, `Al Ruwayyah`, `Lehbab`. These need polygons
or a building-level match (M2), not a name guess.

After changing the aliases, run `dpi load-communities` (refreshes common names) and `dpi rematch-communities`
(fills the community for stored rows that have none) instead of re-importing.

## Still open

- Is there a downloadable service charge index, and an RTA GTFS feed?
- Source of building footprints or coordinates (see summary).
- Which rent export is complete (19 Oct or 2 Nov).
- Licence wording on Dubai Pulse: the Land Registry page says `notspecified`; confirm before launch.
- Coordinate system of the Sheryan `xcoordinate` and `ycoordinate`.

## Bundled files

### `web/public/data/dubai_communities.geojson`
234 community polygons copied from osp-crm (2026-10-26 fetch): 226 Dubai Municipality statistical
communities (`code` = community number) and 8 master-community outlines from OpenStreetMap (ODbL).
Confirm the Dubai Municipality licence on the official download page before launch.

## Off-plan and unfinished projects (dld_projects)

The Projects file names projects in Arabic (`project_name`), so joining it to sales by name rarely works. `dpi import-projects`
now also stores every ACTIVE, NOT_STARTED and PENDING project, keyed by `project_number`, in `dld_projects` (migration 0007), placed
by `area_name_en`. This is what lists off-plan launches that have no sales yet on community pages. The file does publish
`no_of_units` and `no_of_buildings` (units filed for the project, not units left for sale). Dates shown are `project_end_date`
(planned end), or `completion_date` when that is all there is. Re-run `dpi push-public` to copy the table to the hosted database.

`dld_project_snapshots` (migration 0018) keeps each load's dates (end/completion date, status, % built) by `project_number` and file date. The
Projects file holds one snapshot, so a past date can only be revised or delayed once a later file is loaded; pass the right `--source-date` on
`dpi import-projects`. Community pages show "Revised: DLD filed X in its <date> file" only when two snapshots disagree, and "Date passed N months
ago, not marked finished" for unfinished projects. No cause is stated, no developer score. DLD seems to overwrite the planned date when a project
finishes, so delays on finished projects cannot be measured from this file. Developer-website handover claims are not used (CLAUDE.md rule).

## Showing anonymous sale rows (licence check, 2026-11-16)

Building pages list individual sales as date, bedrooms, size, price, price per sq ft and ready/off-plan status. No unit numbers, floors,
parties or transaction references are shown, and nothing links a row to a person. The Dubai Pulse Land Registry licence still reads
`notspecified` in this repo's notes, so **reuse terms for showing transaction rows are not confirmed**. Owner action: confirm the wording on
the Dubai Pulse dataset page (or ask DLD) before launch. If the answer is no, the list can be cut to aggregates without other changes
(`ComparableSales` in `web/components`).

## Rent placement by unit size (2026-11-17)

Rents that name a project but not the tower are placed by exact unit size against that project's towers. Because only the
project's own towers compete, 3 earlier sales of the layout are now enough (was 6). Rents with no project still need 6.
Checked on the hosted data (apartment sales since 2025 placed from earlier sales, multi-tower projects only): 3 sales gives
the right tower 95.1% of the time (1,961 of 2,061 picks) against 96.8% at 6 sales (1,564 of 1,615), and places about 28% more.
Placed rents stay marked `size` and shown as "Estimated from unit size". Re-run `dpi match-buildings` to apply.

## DLD exports of 27 Nov 2026 (buildings and land registry)

Reviewed read-only on 30 Nov 2026. Neither file has owner, phone, ID or birth columns.

| File | Rows | Notes |
| --- | --- | --- |
| `buildings_2026-11-27_17-42-55_0001.csv` | 259,717 | Same 46 columns as the 2 Nov file. 805 new property ids (699 villas, 106 buildings), 149 gone, some fields filled in (master project 566, floors 34, parcel 173). No building names or coordinates. `floors` and `bld_levels` disagree on 5,022 of 6,861 rows that have both, so only `floors` is used. |
| `land_registry_2026-11-27_17-42-45_0001.csv` | 267,381 | One row per plot (`property_id` unique); 3,177 repeated (area, land number) pairs are sub-plots. `is_free_hold` 97% filled, `actual_area` 99.8% (a few absurd values, capped at 1,000,000 sqm), project name 35%, master project 42%. |

Join (area, land number) finds a plot for 99.6% of buildings rows. About 88% of land registry rows resolve to a Dubai
Municipality community by name; the rest are skipped, never guessed.

`dpi import-plot-facts --land-registry <file> --dld-buildings <file> --source-date 2026-11-27` prints match counts
(dry run). `--apply` writes `buildings.tenure` (`freehold` / `non_freehold`; DLD does not say which non-freehold kind),
`plot_area_sqm` (only when one plot carries the number) and `elevator_count`. Show with source "DLD" and date 27 Nov 2026.

## Dubai Municipality building files (26 Oct 2026)

Reviewed read-only on 30 Nov 2026 (see `findings/municipality-building-files-2026-11-30.md` in the project files).
No personal columns. These are municipality building ids, not DLD `property_id`s, so the only link to our buildings is
the parcel: our (community, land number) -> `land_registry.parcel_id` -> `building_summary_information.parcel_id`.

| File | Rows | Use |
| --- | --- | --- |
| `building_summary_information_2026-10-26_15-45-26_0001.csv` | 536,946 | Type, status, usage text, construction year (36% filled), lifts, floors, parcel. |
| `building_usages_2026-10-26_15-44-48_000{1,2}.csv` | 1,078,662 | building_id + usage_id, decoded by `building_usages_lookup` (21 ids; the lookup spells "Resedential"). |
| `project_building_information_*`, `buildings_2026-07-15_*` | 208,946 / 918,591 | Not used: no matching ids / older and thinner. |

`dpi municipality-join` (dry run, writes only a review CSV): a building gets usage only when it is alone on its plot
and every live multi-storey record on the parcel agrees; a completion year only when exactly one record exists and the
year is 1960 to 2026. Show with source "Dubai Municipality" and date 26 Oct 2026. Municipality floor counts disagree
with DLD, so they are never written over `floors`.

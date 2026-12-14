"""Command line entry point: `dpi profile <file.csv>` prints a column profile as Markdown."""
from __future__ import annotations

import argparse
import re
import sys
from datetime import date
from pathlib import Path

from dpi.profile import profile_csv, to_markdown


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="dpi")
    sub = parser.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("profile", help="Profile a CSV's columns for docs/datasets.md")
    p.add_argument("path", type=Path)
    p.add_argument("--title", default=None)
    p.add_argument("--limit", type=int, default=200_000, help="rows to read (default 200,000)")
    lc = sub.add_parser("load-communities", help="Load community polygons into the database")
    lc.add_argument("--path", type=Path, default=Path("web/public/data/dubai_communities.geojson"))
    imp = sub.add_parser("import-dld", help="Import a DLD sales or rent contracts CSV")
    imp.add_argument("--kind", choices=["sale", "rent"], required=True)
    imp.add_argument("--source-date", required=True, help="YYYY-MM-DD, the date of the downloaded file")
    imp.add_argument("path", type=Path)
    mg = sub.add_parser("migrate", help="Apply new db/migrations files to an existing database")
    mg.add_argument("--dir", type=Path, default=None)
    mb = sub.add_parser("match-buildings", help="M2: build buildings from sale names and link sales and rents")
    mb.add_argument("--crosswalk", type=Path, help="building_crosswalk.csv from the Green List spike (optional)")
    mb.add_argument("--dld-buildings", type=Path, help="DLD buildings CSV, for floors (optional)")
    mb.add_argument("--min-sales", type=int, default=3)
    pb = sub.add_parser("place-buildings", help="Map positions from OpenStreetMap, hand placing and shared plots")
    pb.add_argument("--osm-json", type=Path, help="saved Overpass JSON (named buildings)")
    pb.add_argument("--fetch", action="store_true", help="download named OSM buildings from Overpass")
    pb.add_argument("--save-osm", type=Path, help="where to save the downloaded Overpass JSON")
    pb.add_argument("--manual", type=Path, default=Path("db/seeds/manual_positions.csv"))
    pb.add_argument("--communities", default="392,681,346", help="DM codes to place (comma separated, empty = all)")
    pb.add_argument("--nominatim", action="store_true",
                    help="look up still-unplaced towers by name in OpenStreetMap's search (1 request a second, cached)")
    pb.add_argument("--nominatim-cache", type=Path, default=Path("data/clean/nominatim_cache.json"))
    ur = sub.add_parser("unplaced-report", help="List buildings with no map position, busiest first, to place by hand (read-only)")
    ur.add_argument("--out", type=Path, default=Path("data/clean/unplaced_buildings.csv"))
    ur.add_argument("--limit", type=int, default=300)
    ur.add_argument("--communities", default="", help="DM codes (comma separated, empty = all)")
    cu = sub.add_parser("classify-unplaced", help="Flag buildings with no map position as 'real building, position unknown' or 'likely off-plan / not built' from the records (read-only)")
    cu.add_argument("--out", type=Path, default=Path("data/clean/unplaced_classified.csv"))
    sub.add_parser("rent-gaps", help="Why rent contracts have no building, in groups (read-only)")
    ip = sub.add_parser("import-projects", help="DLD Projects file: developer, status, %% completed, dates (off-plan facts)")
    ip.add_argument("path", type=Path)
    ip.add_argument("--source-date", type=date.fromisoformat, default=None,
                    help="date of the export (YYYY-MM-DD); read from the file name when left out")
    ld = sub.add_parser("link-developers", help="Link projects to DLD developer ids and names (Projects file, sales files, optional Developers register); dry run unless --apply")
    ld.add_argument("projects", type=Path, help="DLD Projects file (6 Jul 2026 or newer)")
    ld.add_argument("--sales", type=Path, nargs="*", default=[], help="DLD sales part files: bridge from project name to project number")
    ld.add_argument("--register", type=Path, default=None, help="DLD Developers register CSV (names the other developer ids)")
    ld.add_argument("--aliases", type=Path, default=Path("db/seeds/developer_aliases.csv"), help="reviewed English names; only status=reviewed rows are used")
    ld.add_argument("--source-date", type=date.fromisoformat, default=None, help="date of the Projects file (YYYY-MM-DD); read from the file name when left out")
    ld.add_argument("--apply", action="store_true", help="write to the database (default is a dry run)")
    sc = sub.add_parser("import-service-charges", help="DLD Owners Association Service Charges CSV (Data Dubai) onto buildings")
    sc.add_argument("path", type=Path)
    sc.add_argument("--source-date", required=True, help="YYYY-MM-DD, the date the file was downloaded")
    sc.add_argument("--review-out", type=Path, default=Path("data/clean/service_charge_review.csv"))
    sc.add_argument("--reviewed", type=Path, default=None, help="the review CSV with accept = y on the rows to link")
    sc.add_argument("--exclude", default="", help="comma-separated building ids never to link (checked wrong or unsure)")
    sc.add_argument("--dry-run", action="store_true", help="match and report, write nothing to the database (still writes the review CSV)")
    im = sub.add_parser("import-images", help="Bulk building photos from a manifest CSV (stored hidden until approved)")
    im.add_argument("manifest", type=Path)
    im.add_argument("--approve", action="store_true", help="make the imported images visible straight away")
    im.add_argument("--dry-run", action="store_true", help="check every row, store nothing, upload nothing")
    ap = sub.add_parser("approve-images", help="Make stored images visible (all pending, or only the building slugs given)")
    ap.add_argument("slugs", nargs="*")
    fc = sub.add_parser("find-commons-images", help="List free-licence Wikimedia Commons photos for busy buildings, to review")
    fc.add_argument("--out", type=Path, default=Path("data/clean/commons_candidates.csv"))
    fc.add_argument("--communities", default="392,681,346")
    fc.add_argument("--per-building", type=int, default=3)
    fc.add_argument("--limit", type=int, default=100, help="how many buildings to look up (busiest first)")
    cb = sub.add_parser("classify-buildings", help="Residential, commercial, mixed, hotel or unknown for every building")
    cb.add_argument("--manual", type=Path, default=Path("db/seeds/manual_building_types.csv"))
    cb.add_argument("--dry-run", action="store_true", help="count only: print the report and write nothing to the database")
    cb.add_argument("--hotels-out", type=Path, default=None, help="write the hotel and hotel apartment buildings to this CSV")
    pf = sub.add_parser("import-plot-facts", help="Tenure, plot area and elevators from the DLD land registry and buildings files (dry run unless --apply)")
    pf.add_argument("--land-registry", type=Path, required=True)
    pf.add_argument("--dld-buildings", type=Path, default=None)
    pf.add_argument("--source-date", type=date.fromisoformat, required=True, help="YYYY-MM-DD of the DLD export")
    pf.add_argument("--apply", action="store_true", help="write to the database (default is a read-only dry run)")
    mj = sub.add_parser("municipality-join", help="Usage and completion year from the Dubai Municipality building files, joined by parcel (read-only dry run, writes a review CSV)")
    mj.add_argument("--land-registry", type=Path, required=True)
    mj.add_argument("--summary", type=Path, required=True, help="building_summary_information CSV")
    mj.add_argument("--usages", type=Path, nargs="+", required=True, help="building_usages CSV parts")
    mj.add_argument("--usage-lookup", type=Path, required=True, help="building_usages_lookup CSV")
    mj.add_argument("--out", type=Path, default=Path("data/clean/municipality_join.csv"))
    sub.add_parser("compute-metrics", help="Trailing 12-month medians, yields and monthly series")
    sub.add_parser("rent-backtest", help="How often rents placed by unit size land in the right tower (read-only)")
    lp = sub.add_parser("load-pois", help="Nearby places: KHDA schools, DHA facilities, OpenStreetMap")
    lp.add_argument("--khda", type=Path)
    lp.add_argument("--sheryan", type=Path)
    lp.add_argument("--osm-json", type=Path)
    lp.add_argument("--fetch-osm", action="store_true")
    lp.add_argument("--save-osm", type=Path)
    lp.add_argument("--source-date", required=True, help="YYYY-MM-DD of the files (or of the OSM download)")
    cp = sub.add_parser("clean-pois", help="Switch off nearby places that are generic, mislabelled or listed twice (dry run unless --apply)")
    cp.add_argument("--apply", action="store_true")
    tn = sub.add_parser("tidy-names", help="Fix display names like 'Tfg', 'Wharf Ii', 'springs-phase-2' (dry run unless --apply)")
    tn.add_argument("--apply", action="store_true")
    tn.add_argument("--undo", action="store_true", help="put back the original names saved by an earlier --apply (dry run unless --apply)")
    lm = sub.add_parser("fetch-landmarks",
                        help="Well-known venues from OpenStreetMap, written to the map's landmarks file (no database needed)")
    lm.add_argument("--osm-json", type=Path, help="use a saved Overpass answer instead of downloading")
    lm.add_argument("--areas", type=Path, default=Path("web/public/data/dubai_communities.geojson"))
    lm.add_argument("--out", type=Path, default=Path("web/public/data/dubai_landmarks.geojson"))
    sub.add_parser("rematch-communities",
                   help="Fill the community for stored sales and rents that have none, using the latest name fixes")
    gc = sub.add_parser("group-complexes", help="Group sibling towers (A/B, 1/2) into complexes, set master communities, "
                                                "and propose shared approximate positions. Dry run unless --apply / --write-positions")
    gc.add_argument("--apply", action="store_true", help="save complex_key, complex_name and master_community on buildings")
    gc.add_argument("--write-positions", action="store_true", help="append approximate rows for unplaced siblings to the seed file")
    gc.add_argument("--worklist", type=Path, help="write a CSV of complexes with no pin yet: one lookup places every tower in it")
    gc.add_argument("--seed", type=Path, default=Path("db/seeds/manual_positions.csv"))
    ip = sub.add_parser("import-positions",
                        help="Read a filled-in towers Excel sheet and add the valid positions to db/seeds/manual_positions.csv")
    ip.add_argument("sheet", type=Path)
    ip.add_argument("--seed", type=Path, default=Path("db/seeds/manual_positions.csv"))
    ip.add_argument("--fix-swapped", action="store_true", help="apply rows whose latitude and longitude are swapped, the right way round")
    ip.add_argument("--overwrite", action="store_true", help="replace a position already in the seed file")
    ip.add_argument("--allow-geocoded", action="store_true",
                    help="accept rows whose note carries the [geocode] marker, saved as 'geocoded, approximate' (off by default; "
                         "jittered/centroid notes are still refused)")
    ip.add_argument("--dry-run", action="store_true", help="check and report only, write nothing")
    pq = sub.add_parser("push-positions", help="Copy building map positions to a hosted database, adding only (dry run by default)")
    pq.add_argument("--target-env", default="HOSTED_DATABASE_URL",
                    help="environment variable holding the target connection string (never pass it on the command line)")
    pq.add_argument("--sources", default="manual", help="comma-separated geom_source values to copy (default: manual)")
    pq.add_argument("--update-existing", action="store_true",
                    help="also move hosted positions that differ from ours by more than 1 m (default: only fill empty ones)")
    pq.add_argument("--apply", action="store_true", help="write the positions; without it nothing is written")
    vc = sub.add_parser("load-villa-clusters",
                        help="Villa and townhouse clusters (one map point per project) from a CSV; dry run unless --apply")
    vc.add_argument("file", type=Path)
    vc.add_argument("--source-date", default=None, help="date of the audit and lookups, YYYY-MM-DD (default: today)")
    vc.add_argument("--apply", action="store_true", help="write the clusters and their figures; without it nothing is written")
    gt = sub.add_parser("load-greenlist-towers",
                        help="Building pages (no map position) for new towers on the property list, from a CSV; dry run unless --apply")
    gt.add_argument("file", type=Path)
    gt.add_argument("--apply", action="store_true", help="write the pages; without it nothing is written")
    pp = sub.add_parser("push-public", help="Copy the public tables the web app reads to a hosted database")
    pp.add_argument("--target-env", default="HOSTED_DATABASE_URL",
                    help="environment variable holding the target connection string (never pass it on the command line)")
    pp.add_argument("--communities", default="392,681,346", help="DM codes whose sales and rents are copied")
    pp.add_argument("--years", type=int, default=10, help="years of sales (and of rents unless --rent-years)")
    pp.add_argument("--rent-years", type=int, default=None, help="years of rents (default: --years)")
    pp.add_argument("--all-structure", action="store_true",
                    help="copy buildings, aliases and summaries for every community; sales and rents "
                         "still only for --communities")
    pp.add_argument("--add", action="store_true",
                    help="only add sales and rents for --communities; nothing is emptied. Per community the old "
                         "rows are replaced, so a re-run after an interruption is safe")
    pp.add_argument("--summaries-only", action="store_true",
                    help="replace only building_summary, community_summary and community_metrics on the target "
                         "(run after compute-metrics); nothing else is touched or emptied")
    pp.add_argument("--dry-run", action="store_true", help="with --add: print row counts and the size estimate only")
    pp.add_argument("--force-size", action="store_true", help="with --add: run even above 90%% of 500 MB")
    hl = sub.add_parser("hosted-login",
                        help="Make a hosted-database login whose password stays in pipeline/.env.hosted")
    hl.add_argument("--role", required=True, help="e.g. dpi_push (uploads) or dpi_web (the website, read-only)")
    hl.add_argument("--env-name", required=True, help="e.g. HOSTED_DATABASE_URL or WEB_DATABASE_URL")
    hl.add_argument("--project-ref", default="bpofhxraugwdhhskxsew")
    hl.add_argument("--region", default="ap-southeast-1")
    hl.add_argument("--file", type=Path, default=Path("pipeline/.env.hosted"))
    hl.add_argument("--check", action="store_true",
                    help="after the role exists: try the saved string, fixing the pooler host if needed")
    args = parser.parse_args(argv)

    if args.cmd == "profile":
        cols = profile_csv(args.path, args.limit)
        sys.stdout.write(to_markdown(args.title or args.path.name, cols))
    elif args.cmd == "load-communities":
        from dpi import communities
        from dpi.db import connect

        with connect() as conn:
            total, launch = communities.load(conn, args.path)
        print(f"communities: {total} rows, {launch} launch")
    elif args.cmd == "import-dld":
        from dpi.db import connect
        from dpi.importers import dld

        with connect() as conn:
            resolver = _resolver(conn)
            report = dld.import_file(conn, args.path, args.kind, date.fromisoformat(args.source_date), resolver)
        print(report.render())
    elif args.cmd == "migrate":
        from dpi import migrate
        from dpi.db import connect

        with connect() as conn:
            done = migrate.run(conn, args.dir) if args.dir else migrate.run(conn)
        print("applied: " + (", ".join(done) if done else "nothing new"))
    elif args.cmd == "match-buildings":
        from dpi.db import connect
        from dpi.matching import buildings

        with connect() as conn:
            print(buildings.run(conn, args.crosswalk, args.dld_buildings, args.min_sales).render())
    elif args.cmd == "place-buildings":
        import json

        from dpi.db import connect
        from dpi.matching import osm

        codes = [c.strip() for c in args.communities.split(",") if c.strip()]
        with connect() as conn:
            data = None
            if args.osm_json:
                data = json.loads(args.osm_json.read_text(encoding="utf-8"))
            elif args.fetch:
                data = osm.fetch(osm.community_bbox(conn, codes))
                if args.save_osm:
                    args.save_osm.write_text(json.dumps(data), encoding="utf-8")
            lookup = osm.Nominatim(args.nominatim_cache) if args.nominatim else None
            print(osm.place(conn, data, args.manual, codes, lookup).render())
    elif args.cmd == "unplaced-report":
        from dpi.db import connect
        from dpi.matching import gaps

        codes = [c.strip() for c in args.communities.split(",") if c.strip()]
        with connect() as conn:
            rows = gaps.unplaced_rows(conn, args.limit, codes or None)
        gaps.write_unplaced(rows, args.out)
        print(f"{len(rows)} unplaced buildings written to {args.out} (fill lat and lng, then copy rows into db/seeds/manual_positions.csv)")
    elif args.cmd == "classify-unplaced":
        from collections import Counter

        from dpi.db import connect
        from dpi.matching import gaps

        with connect() as conn:
            rows = gaps.classify_rows(conn)
        gaps.write_classified(rows, args.out)
        for flag, n in Counter(r["flag"] for r in rows).most_common():
            print(f"{n:5d}  {flag}")
        print(f"{len(rows)} unplaced buildings written to {args.out} (read-only; nothing in the database changed)")
    elif args.cmd == "rent-gaps":
        from dpi.db import connect
        from dpi.matching import gaps

        with connect() as conn:
            print(gaps.render_rent_gaps(gaps.rent_gap_rows(conn)))
    elif args.cmd == "import-projects":
        from dpi.db import connect
        from dpi.importers import projects

        with connect() as conn:
            print(projects.import_file(conn, args.path).render())
            sd = args.source_date
            if sd is None:
                m = re.search(r"(\d{4}-\d{2}-\d{2})", args.path.name)
                if not m:
                    raise SystemExit("Give --source-date YYYY-MM-DD (no date in the file name).")
                sd = date.fromisoformat(m.group(1))
            print(projects.import_pipeline(conn, args.path, _resolver(conn), sd))
    elif args.cmd == "link-developers":
        from dpi.db import connect
        from dpi.importers import developers

        sd = args.source_date
        if sd is None:
            m = re.search(r"(\d{4}-\d{2}-\d{2})", args.projects.name)
            if not m:
                raise SystemExit("Give --source-date YYYY-MM-DD (no date in the file name).")
            sd = date.fromisoformat(m.group(1))
        with connect() as conn:
            print(developers.link_developers(conn, args.projects, args.sales, _resolver(conn), sd, args.register, args.aliases, args.apply))
    elif args.cmd == "import-service-charges":
        from dpi.db import connect
        from dpi.importers import service_charges

        with connect() as conn:
            print(service_charges.import_file(conn, args.path, args.source_date, args.review_out, args.reviewed, args.dry_run,
                                                frozenset(int(x) for x in args.exclude.split(',') if x.strip())).render())
        print(f"Review candidates: {args.review_out} (put y in the accept column, then re-run with --reviewed {args.review_out})")
    elif args.cmd == "import-images":
        from dpi import images
        from dpi.db import connect

        with connect() as conn:
            print(images.import_manifest(conn, args.manifest, args.approve, args.dry_run).render())
    elif args.cmd == "approve-images":
        from dpi import images
        from dpi.db import connect

        with connect() as conn:
            print(f"approved {images.approve(conn, args.slugs or None)} images")
    elif args.cmd == "find-commons-images":
        from dpi import images
        from dpi.db import connect

        codes = [c.strip() for c in args.communities.split(",") if c.strip()]
        args.out.parent.mkdir(parents=True, exist_ok=True)
        with connect() as conn:
            n = images.write_commons_manifest(conn, args.out, codes, args.per_building, args.limit)
        print(f"{n} candidate photos written to {args.out}. Open it, delete rows that do not show the building, "
              f"then run: dpi import-images {args.out} --approve")
    elif args.cmd == "classify-buildings":
        from dpi.db import connect
        from dpi.matching import building_kind, building_use

        with connect() as conn:
            print(building_use.run(conn, args.manual, dry_run=args.dry_run).render())
            print(building_kind.run(conn, args.manual, dry_run=args.dry_run, hotel_csv=args.hotels_out).render())
            if args.dry_run:
                print("dry run: nothing was written to the database")
    elif args.cmd == "import-plot-facts":
        from dpi.db import connect
        from dpi.importers import plot_facts

        with connect() as conn:
            print(plot_facts.run(conn, args.land_registry, args.dld_buildings, args.source_date, _resolver(conn),
                                 dry_run=not args.apply).render())
    elif args.cmd == "municipality-join":
        from dpi.db import connect
        from dpi.importers import municipality_join

        with connect() as conn:
            print(municipality_join.run(conn, args.land_registry, args.summary, args.usages, args.usage_lookup, args.out,
                                        _resolver(conn)).render())
        print(f"Review CSV: {args.out}")
    elif args.cmd == "compute-metrics":
        from dpi.db import connect
        from dpi.metrics import compute

        with connect() as conn:
            print(compute.run(conn).render())
    elif args.cmd == "rent-backtest":
        from dpi.db import connect
        from dpi.matching import rents

        with connect() as conn:
            print(rents.backtest(conn).render())
    elif args.cmd == "load-pois":
        import json

        from dpi.db import connect
        from dpi.load import pois

        sd = date.fromisoformat(args.source_date)
        with connect() as conn:
            if args.khda:
                print("KHDA schools:", pois.replace_source(conn, "khda", sd, pois.read_khda(args.khda)))
            if args.sheryan:
                print("DHA facilities:", pois.replace_source(conn, "dha_sheryan", sd, pois.read_sheryan(args.sheryan)))
            data = None
            if args.osm_json:
                data = json.loads(args.osm_json.read_text(encoding="utf-8"))
            elif args.fetch_osm:
                data = pois.fetch_osm()
                if args.save_osm:
                    args.save_osm.write_text(json.dumps(data), encoding="utf-8")
            if data:
                print("OpenStreetMap places:", pois.replace_source(conn, "osm", sd, pois.read_osm(data)))
    elif args.cmd == "clean-pois":
        from dpi.db import connect
        from dpi.load import poi_rules

        with connect() as conn:
            print(poi_rules.clean(conn, apply=args.apply))
    elif args.cmd == "tidy-names":
        from dpi.db import connect
        from dpi.tidy_names import run, undo

        with connect() as conn:
            print((undo if args.undo else run)(conn, apply=args.apply))
    elif args.cmd == "fetch-landmarks":
        import json

        from dpi.load import landmarks

        data = json.loads(args.osm_json.read_text(encoding="utf-8")) if args.osm_json else landmarks.fetch()
        out = landmarks.build(data, json.loads(args.areas.read_text(encoding="utf-8")))
        if not out["features"] or not out["meta"]["asOf"]:
            raise SystemExit("No landmarks or no OpenStreetMap date in the answer; the file was left as it is.")
        args.out.write_text(landmarks.to_text(out), encoding="utf-8")
        print(f"{len(out['features'])} landmarks (OpenStreetMap, {out['meta']['asOf']}) written to {args.out}")
    elif args.cmd == "rematch-communities":
        from dpi.db import connect
        from dpi.importers import dld

        with connect() as conn:
            resolver = _resolver(conn)
            updated = dld.rematch_communities(conn, resolver)
        for table, n in updated.items():
            print(f"{table}: {n} rows now have a community")
        if resolver.unmatched:
            print("still unmatched (distinct raw areas):", len(resolver.unmatched))
    elif args.cmd == "push-public":
        import os

        import psycopg

        from dpi import push_public
        from dpi.db import connect

        target_url = os.environ.get(args.target_env)
        if not target_url:
            raise SystemExit(f"{args.target_env} is not set.")
        codes = [c.strip() for c in args.communities.split(",") if c.strip()]
        if args.summaries_only:
            with connect() as src, psycopg.connect(target_url) as dst:
                print(push_public.run_summaries(src, dst))
            return 0
        if args.add:
            with connect() as src, psycopg.connect(target_url) as dst:
                print(push_public.run_add(src, dst, codes, args.years, args.rent_years or args.years,
                                          dry_run=args.dry_run, force_size=args.force_size))
            return 0
        with connect() as src, psycopg.connect(target_url) as dst:
            print(push_public.run(src, dst, codes, args.years, rent_years=args.rent_years,
                                   all_structure=args.all_structure).render())
    elif args.cmd == "push-positions":
        import psycopg

        from dpi import push_positions
        from dpi.db import connect

        target_url = os.environ.get(args.target_env)
        if not target_url:
            raise SystemExit(f"{args.target_env} is not set.")
        srcs = tuple(x.strip() for x in args.sources.split(",") if x.strip())
        with connect() as src, psycopg.connect(target_url) as dst:
            print(push_positions.run(src, dst, srcs, update_existing=args.update_existing,
                                     dry_run=not args.apply).render())
    elif args.cmd == "load-villa-clusters":
        from dpi import villa_clusters
        from dpi.db import connect

        with connect() as conn:
            print(villa_clusters.run(conn, args.file, args.apply,
                                     date.fromisoformat(args.source_date) if args.source_date else None).render())
    elif args.cmd == "load-greenlist-towers":
        from dpi import greenlist_towers
        from dpi.db import connect

        with connect() as conn:
            print(greenlist_towers.run(conn, args.file, args.apply).render())
    elif args.cmd == "group-complexes":
        from dpi.db import connect
        from dpi.matching import complexes
        with connect() as conn:
            print(complexes.run(conn, args.seed, args.apply, args.write_positions, args.worklist))
    elif args.cmd == "import-positions":
        from dpi.matching import manual_sheet

        rep = manual_sheet.apply(args.sheet, args.seed, fix_swapped=args.fix_swapped, overwrite=args.overwrite,
                                 dry_run=args.dry_run, allow_geocoded=args.allow_geocoded)
        print(rep.render())
        if rep.applied and not args.dry_run:
            print(f"Written to {args.seed}. Next: dpi place-buildings ... (manual positions always win), then push-public.")
        elif args.dry_run:
            print("Dry run: nothing written.")
    elif args.cmd == "hosted-login":
        _hosted_login(args)
    return 0


def _hosted_login(args) -> None:
    import secrets

    from dpi import hosted

    hosts = [f"aws-1-{args.region}.pooler.supabase.com", f"aws-0-{args.region}.pooler.supabase.com"]
    if not args.check:
        password = secrets.token_urlsafe(32)
        hosted.set_env_line(args.file, args.env_name, hosted.pooler_url(args.role, args.project_ref, password, hosts[0]))
        print(f"Saved {args.env_name} in {args.file} (the password is only in that file).")
        print(f"Verifier for {args.role}, safe to share:")
        print(hosted.scram_verifier(password))
        return
    import psycopg

    url = hosted.read_env_line(args.file, args.env_name)
    if not url:
        raise SystemExit(f"{args.env_name} is not in {args.file}.")
    for host in hosts:
        candidate = url.replace(hosts[0], host).replace(hosts[1], host)
        try:
            with psycopg.connect(candidate, connect_timeout=15) as conn:
                conn.execute("select 1")
        except psycopg.OperationalError as e:
            print(f"{host}: {str(e).splitlines()[0][:160]}")
            continue
        hosted.set_env_line(args.file, args.env_name, candidate)
        print(f"OK: {args.role} connects through {host}.")
        return
    raise SystemExit("Could not connect with either pooler host.")


def _resolver(conn):
    from dpi.names import CommunityRef, CommunityResolver

    with conn.cursor() as cur:
        cur.execute("select id, name_official, name_common from communities")
        resolver = CommunityResolver([CommunityRef(*r) for r in cur.fetchall()])
    if not resolver._by_key:
        raise SystemExit("No communities loaded. Run `dpi load-communities` first.")
    return resolver


if __name__ == "__main__":
    raise SystemExit(main())

"""Dubai Municipality building files -> usage and completion year per building, joined by parcel. READ-ONLY.

Our buildings carry (community, land number); the DLD land registry maps that to a municipality parcel id; the
municipality building summary then lists the buildings on that parcel. Nothing is guessed: a building gets facts only
when it is the only one of ours on its plot and the parcel's multi-storey records agree (usage) or are exactly one
(completion year). Writes a review CSV only, never the database.
"""
from __future__ import annotations

import csv
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path

SKIP_USES = {"indoor services", "outdoor services", "services block", "others"}
DEAD_STATUS = {"building cancelled", "request for demolition", "demolition approved", "expired"}
YEAR_MIN, YEAR_MAX = 1960, 2026


def pid(v) -> str:
    s = str(v or "").strip()
    return s[:-3] if s.endswith(".00") else (s.split(".")[0] if s.replace(".", "", 1).isdigit() else s)


def read_usage_lookup(path: Path) -> dict[str, str]:
    with open(path, encoding="utf-8-sig", newline="") as fh:
        return {pid(r["usage_id"]): (r["usage_description_english"] or "").strip().replace("Resedential", "Residential")
                for r in csv.DictReader(fh)}


def read_usages(paths: list[Path], lookup: dict[str, str]) -> dict[str, set[str]]:
    out: dict[str, set[str]] = defaultdict(set)
    for p in paths:
        with open(p, encoding="utf-8-sig", newline="") as fh:
            for r in csv.DictReader(fh):
                name = lookup.get(pid(r.get("usage_id")))
                if name:
                    out[pid(r.get("building_id"))].add(name)
    return out


@dataclass
class ParcelInfo:
    buildings: list[tuple[str, int | None]] = field(default_factory=list)  # (building_id, completion year)


def read_summary(path: Path) -> dict[str, ParcelInfo]:
    """Live multi-storey municipality buildings per parcel."""
    out: dict[str, ParcelInfo] = defaultdict(ParcelInfo)
    with open(path, encoding="utf-8-sig", errors="replace", newline="") as fh:
        for r in csv.DictReader(fh):
            if (r.get("building_type_english") or "").strip() != "Multi Storey":
                continue
            if (r.get("building_status_english") or "").strip().lower() in DEAD_STATUS:
                continue
            try:
                y = int(float(r.get("building_construction_year") or ""))
            except ValueError:
                y = None
            if y is not None and not YEAR_MIN <= y <= YEAR_MAX:
                y = None
            out[pid(r.get("parcel_id"))].buildings.append((pid(r.get("building_id")), y))
    return out


def read_land_parcels(path: Path, resolver) -> dict[tuple[int, str], set[str]]:
    out: dict[tuple[int, str], set[str]] = defaultdict(set)
    with open(path, encoding="utf-8-sig", errors="replace", newline="") as fh:
        for r in csv.DictReader(fh):
            cid = resolver.resolve(r.get("area_name_en"))
            land, parcel = pid(r.get("land_number")), pid(r.get("parcel_id"))
            if cid is not None and land and parcel:
                out[(cid, land)].add(parcel)
    return out


def main_uses(building_ids: list[str], usages: dict[str, set[str]]) -> frozenset[str] | None:
    """Uses of the parcel's buildings when they all agree (ignoring service blocks); None when they differ or unknown."""
    sets = {frozenset(u for u in usages.get(b, ()) if u.lower() not in SKIP_USES) for b in building_ids}
    if len(sets) != 1:
        return None
    s = next(iter(sets))
    return s or None


@dataclass
class Report:
    buildings: int = 0
    shared_plot: int = 0
    no_parcel: int = 0
    no_municipality: int = 0
    usage_set: int = 0
    usage_disagree: int = 0
    year_set: int = 0
    year_ambiguous: int = 0
    hotel_apartment: int = 0

    def render(self) -> str:
        return "\n".join([
            "Municipality join, DRY RUN (nothing written to the database)",
            f"  buildings with a land number: {self.buildings}",
            f"  skipped, plot shared with another of our buildings: {self.shared_plot}",
            f"  skipped, no unique parcel in the land registry: {self.no_parcel}",
            f"  skipped, no live multi-storey municipality record on the parcel: {self.no_municipality}",
            f"  usage found (all records agree): {self.usage_set}; records disagree: {self.usage_disagree}; of usage found, includes Hotel Apartment: {self.hotel_apartment}",
            f"  completion year found (exactly one record): {self.year_set}; several records, left empty: {self.year_ambiguous}",
        ])


def run(conn, land_registry: Path, summary: Path, usages: list[Path], usage_lookup: Path, out_csv: Path, resolver) -> Report:
    parcels_by_plot = read_land_parcels(land_registry, resolver)
    by_parcel = read_summary(summary)
    use = read_usages(usages, read_usage_lookup(usage_lookup))
    rep = Report()
    with conn.cursor() as cur:
        cur.execute("select id, slug, name_en, community_id, land_number, floors from buildings where land_number is not null")
        rows = cur.fetchall()
    plot_count: dict[tuple[int, str], int] = defaultdict(int)
    for _, _, _, cid, land, _ in rows:
        plot_count[(cid, str(land).split(".")[0])] += 1
    out_rows = []
    for bid, slug, name, cid, land, floors in rows:
        rep.buildings += 1
        key = (cid, str(land).split(".")[0])
        if plot_count[key] > 1:
            rep.shared_plot += 1
            continue
        ps = parcels_by_plot.get(key, set())
        if len(ps) != 1:
            rep.no_parcel += 1
            continue
        info = by_parcel.get(next(iter(ps)))
        if not info or not info.buildings:
            rep.no_municipality += 1
            continue
        ids = [b for b, _ in info.buildings]
        uses = main_uses(ids, use)
        year = info.buildings[0][1] if len(info.buildings) == 1 else None
        if uses:
            rep.usage_set += 1
            rep.hotel_apartment += "Hotel Apartment" in uses
        else:
            rep.usage_disagree += 1
        if year:
            rep.year_set += 1
        elif len(info.buildings) > 1:
            rep.year_ambiguous += 1
        out_rows.append({"building_id": bid, "slug": slug, "name": name, "parcel_id": next(iter(ps)),
                         "municipality_buildings": len(ids), "usage": " + ".join(sorted(uses)) if uses else "",
                         "completion_year": year or "", "dld_floors": floors or ""})
    out_csv.parent.mkdir(parents=True, exist_ok=True)
    with open(out_csv, "w", encoding="utf-8", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["building_id", "slug", "name", "parcel_id", "municipality_buildings", "usage",
                                           "completion_year", "dld_floors"])
        w.writeheader()
        w.writerows(out_rows)
    return rep

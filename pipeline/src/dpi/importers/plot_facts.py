"""DLD land registry + buildings exports -> tenure, plot area and elevator count on buildings.

Read-only by default (`dry_run=True`): prints match counts and writes nothing. Only market columns are read:
no personal data exists in either file, and none is stored. Nothing is guessed: a plot is used only when the
community and land number identify it, and ambiguous values are left empty and counted.
"""
from __future__ import annotations

import csv
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

MAX_PLOT_SQM = 1_000_000  # DLD has plots of billions of sqm (whole districts); a tower plot is never this big


def _num(v) -> float | None:
    try:
        n = float(str(v).strip())
    except (TypeError, ValueError):
        return None
    return n if n > 0 else None


@dataclass
class Plot:
    freehold: set[str] = field(default_factory=set)  # 'freehold' / 'non_freehold' seen on this land number
    areas: list[float] = field(default_factory=list)
    rows: int = 0

    @property
    def tenure(self) -> str | None:
        return next(iter(self.freehold)) if len(self.freehold) == 1 else None

    @property
    def area(self) -> float | None:
        """Plot area only when exactly one registered plot carries the number and the value is plausible."""
        if self.rows == 1 and self.areas and self.areas[0] <= MAX_PLOT_SQM:
            return self.areas[0]
        return None


def read_land_registry(path: Path, resolver) -> tuple[dict[tuple[int, str], Plot], int]:
    """-> ({(community_id, land_number): Plot}, rows whose area has no community)."""
    out: dict[tuple[int, str], Plot] = {}
    no_community = 0
    with open(path, encoding="utf-8-sig", errors="replace", newline="") as fh:
        for r in csv.DictReader(fh):
            land = str(int(_num(r.get("land_number")) or 0)) if _num(r.get("land_number")) else ""
            cid = resolver.resolve(r.get("area_name_en"))
            if not land:
                continue
            if cid is None:
                no_community += 1
                continue
            p = out.setdefault((cid, land), Plot())
            p.rows += 1
            fh_flag = str(r.get("is_free_hold") or "").strip()
            if fh_flag in ("1", "1.0", "1.00"):
                p.freehold.add("freehold")
            elif fh_flag in ("0", "0.0", "0.00"):
                p.freehold.add("non_freehold")
            a = _num(r.get("actual_area"))
            if a is not None:
                p.areas.append(a)
    return out, no_community


def read_elevators(path: Path | None) -> dict[str, int]:
    """DLD buildings CSV -> {property_id: elevators} (only positive values)."""
    out: dict[str, int] = {}
    if not path:
        return out
    with open(path, encoding="utf-8-sig", errors="replace", newline="") as fh:
        for r in csv.DictReader(fh):
            pid, e = (r.get("property_id") or "").strip(), _num(r.get("elevators"))
            if pid and e is not None:
                out[pid] = int(e)
    return out


@dataclass
class Report:
    buildings: int = 0
    with_plot: int = 0
    tenure_set: int = 0
    tenure_conflict: int = 0
    area_set: int = 0
    area_skipped: int = 0   # several sub-plots or implausible size
    elevators_set: int = 0
    registry_no_community: int = 0
    applied: bool = False

    def render(self) -> str:
        mode = "APPLIED" if self.applied else "DRY RUN (nothing written)"
        pct = lambda n: f"{n} ({100 * n / self.buildings:.1f}%)" if self.buildings else str(n)
        return "\n".join([
            f"Plot facts, {mode}",
            f"  buildings with a land number in the database: {self.buildings}",
            f"  found in the land registry: {pct(self.with_plot)}",
            f"  tenure set: {pct(self.tenure_set)}; plots that disagree (left empty): {self.tenure_conflict}",
            f"  plot area set: {pct(self.area_set)}; left empty (sub-plots or implausible): {self.area_skipped}",
            f"  elevator count set: {pct(self.elevators_set)}",
            f"  land registry rows with no community match (skipped): {self.registry_no_community}",
        ])


def run(conn, registry: Path, buildings_csv: Path | None, source_date: date, resolver, dry_run: bool = True) -> Report:
    plots, no_comm = read_land_registry(registry, resolver)
    elev = read_elevators(buildings_csv)
    rep = Report(registry_no_community=no_comm, applied=not dry_run)
    with conn.cursor() as cur:
        cur.execute("select id, community_id, land_number, dld_building_ids from buildings where land_number is not null")
        rows = cur.fetchall()
        updates = []
        for bid, cid, land, dld_ids in rows:
            rep.buildings += 1
            p = plots.get((cid, str(land).split(".")[0]))
            tenure = area = None
            if p:
                rep.with_plot += 1
                tenure, area = p.tenure, p.area
                if tenure:
                    rep.tenure_set += 1
                elif p.freehold:
                    rep.tenure_conflict += 1
                if area is not None:
                    rep.area_set += 1
                else:
                    rep.area_skipped += 1
            e = None
            if dld_ids and len(dld_ids) == 1:
                e = elev.get(str(dld_ids[0]))
            if e is not None:
                rep.elevators_set += 1
            if tenure or area is not None or e is not None:
                updates.append((tenure, area, e, source_date, bid))
        if not dry_run:
            cur.executemany(
                "update buildings set tenure = coalesce(%s, tenure), plot_area_sqm = coalesce(%s, plot_area_sqm), "
                "elevator_count = coalesce(%s, elevator_count), plot_facts_date = %s where id = %s", updates)
            conn.commit()
    return rep

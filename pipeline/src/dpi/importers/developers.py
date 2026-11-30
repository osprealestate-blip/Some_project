"""Link projects to their developer from the DLD Projects file, without guessing.

What the files give (checked 30 Nov 2026):
- Projects file: `developer_id` per project, but `developer_name` is the *master* developer on every row.
- An id is named only when (a) the DLD Developers register names it, or (b) the same id appears as a
  `master_developer_id` in the Projects file, which has exactly one name for it. Anything else stays unnamed.
- Sales files carry `project_number` and the English project name; that is the bridge from the app's projects
  (keyed by English name and community) to a project number.
- `db/seeds/developer_aliases.csv` supplies English names and slugs; only rows with status `reviewed` are used.
Dry run by default: nothing is written without `apply`.
"""
from __future__ import annotations

import csv
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

from dpi.names import name_key

MIN_SHARE = 0.9          # a project name must map to one project number in at least this share of sales rows


def _id(v) -> str | None:
    v = (v or "").strip()
    if not v:
        return None
    try:
        return str(int(float(v)))
    except ValueError:
        return v


def _s(v) -> str | None:
    return " ".join((v or "").split()) or None


def parse_projects(rows) -> tuple[dict[str, dict], dict[str, str], int]:
    """-> (projects by number, in-file id->name, ids dropped because the file gives them two names)."""
    projects: dict[str, dict] = {}
    seen: dict[str, set[str]] = defaultdict(set)
    for r in rows:
        num = _s(r.get("project_number"))
        if not num:
            continue
        mid, mname = _id(r.get("master_developer_id")), _s(r.get("master_developer_name"))
        projects[num] = {"developer_id": _id(r.get("developer_id")), "master_id": mid, "master_name": mname}
        if mid and mname:
            seen[mid].add(mname)
    names = {i: next(iter(n)) for i, n in seen.items() if len(n) == 1}
    return projects, names, sum(1 for n in seen.values() if len(n) > 1)


def parse_register(rows) -> dict[str, str]:
    """DLD Developers register: first column that looks like an id, first that looks like a name (Arabic or English)."""
    out: dict[str, str] = {}
    for r in rows:
        keys = {re.sub(r"[^a-z0-9]+", "_", (k or "").strip().lower().lstrip("﻿")).strip("_"): v for k, v in r.items()}
        i = next((_id(keys[k]) for k in ("developer_id", "developer_number", "id") if keys.get(k)), None)
        n = next((_s(keys[k]) for k in ("developer_name_ar", "developer_name", "developer_name_en", "name_ar", "name") if keys.get(k)), None)
        if i and n:
            out.setdefault(i, n)
    return out


def load_aliases(path: Path | None) -> dict[str, dict]:
    """Reviewed aliases only. `proposed` rows are ignored until someone sets status to reviewed."""
    if not path or not path.exists():
        return {}
    with path.open(newline="", encoding="utf-8-sig") as f:
        return {_id(r["dld_developer_id"]): r for r in csv.DictReader(f)
                if (r.get("status") or "").strip().lower() == "reviewed" and _id(r.get("dld_developer_id")) and (r.get("slug") or "").strip()}


def bridge(sales_rows, resolver, known: set[str]) -> tuple[dict[tuple[str, int | None], str], dict[str, int]]:
    """(name_key, community_id) -> project number, when one number carries >= MIN_SHARE of the sales rows."""
    votes: dict[tuple[str, int | None], Counter] = defaultdict(Counter)
    for r in sales_rows:
        num = _s(r.get("project_number"))
        key = name_key(r.get("project_name_en"))
        if not num or not key or num not in known:
            continue
        votes[(key, resolver.resolve(r.get("area_name_en")))][num] += 1
    out, stats = {}, {"names": len(votes), "linked": 0, "ambiguous": 0}
    for k, c in votes.items():
        num, n = c.most_common(1)[0]
        if n / sum(c.values()) >= MIN_SHARE:
            out[k] = num
            stats["linked"] += 1
        else:
            stats["ambiguous"] += 1
    return out, stats


@dataclass
class Report:
    lines: list[str] = field(default_factory=list)

    def render(self) -> str:
        return "\n".join(self.lines)


def read_csvs(paths: list[Path]):
    for p in paths:
        with p.open(newline="", encoding="utf-8-sig") as f:
            r = csv.DictReader(f)
            r.fieldnames = [re.sub(r"[^a-z0-9]+", "_", (h or "").strip().lower().lstrip("﻿")).strip("_") for h in (r.fieldnames or [])]
            yield from r


def link_developers(conn, projects_file: Path, sales_files: list[Path], resolver, source_date: date,
                    register: Path | None = None, aliases: Path | None = None, apply: bool = False) -> str:
    rep = Report()
    projects, in_file, dropped = parse_projects(read_csvs([projects_file]))
    reg = parse_register(read_csvs([register])) if register else {}
    alias = load_aliases(aliases)
    names = dict(in_file)
    conflicts = [i for i, n in reg.items() if i in in_file and in_file[i] != n]
    names.update(reg)
    dev_ids = {p["developer_id"] for p in projects.values() if p["developer_id"]}
    named = {i for i in dev_ids if i in names}
    rep.lines += [f"Projects file: {len(projects):,} projects, {len(dev_ids):,} developer ids, {len(named):,} ids named "
                  f"({len(named & set(in_file)):,} from the file itself, {len(reg):,} in the register file), "
                  f"{dropped} ids left unnamed because the file gives them two names, {len(conflicts)} register/file name conflicts, "
                  f"{len(alias)} reviewed English aliases"]
    br, st = bridge(read_csvs(sales_files), resolver, set(projects)) if sales_files else ({}, {"names": 0, "linked": 0, "ambiguous": 0})
    rep.lines.append(f"Sales bridge: {st['names']:,} project names, {st['linked']:,} to one project number, {st['ambiguous']:,} ambiguous (skipped)")
    with conn.cursor() as cur:
        cur.execute("select id, name_key, community_id from projects where name_key is not null")
        db_projects = cur.fetchall()
    linked, with_dev, named_dev, same_as_master = [], 0, 0, 0
    for pid, nk, cid in db_projects:
        num = br.get((nk, cid))
        if not num:
            continue
        p = projects[num]
        linked.append((pid, num, p))
        with_dev += bool(p["developer_id"])
        named_dev += p["developer_id"] in names
        same_as_master += bool(p["developer_id"] and p["developer_id"] == p["master_id"])
    rep.lines.append(f"App projects: {len(db_projects):,}; linked to a DLD project number {len(linked):,}; with a developer id {with_dev:,}; "
                     f"developer named {named_dev:,} (of which the developer is the master itself {same_as_master:,})")
    if apply:
        with conn.cursor() as cur:
            ids: dict[str, int] = {}
            for i in sorted(named):
                a = alias.get(i)
                slug = (a["slug"].strip() if a else f"developer-{i}")
                cur.execute(
                    "insert into developers (name, dld_id, slug, name_ar, name_en, source, source_date) values (%s,%s,%s,%s,%s,%s,%s) "
                    "on conflict (dld_id) do update set name = excluded.name, slug = excluded.slug, name_ar = excluded.name_ar, "
                    "name_en = excluded.name_en, source = excluded.source, source_date = excluded.source_date returning id",
                    ((a["name_en"].strip() if a else names[i]), i, slug, names[i], (a["name_en"].strip() if a else None),
                     "DLD Developers register" if i in reg else "DLD Projects file", source_date))
                ids[i] = cur.fetchone()[0]
            for pid, num, p in linked:
                cur.execute(
                    "update projects set project_number = %s, developer_dld_id = %s, master_developer_dld_id = %s, master_developer_name = %s, "
                    "developer_id = %s, developer_link_date = %s where id = %s",
                    (num, p["developer_id"], p["master_id"], p["master_name"], ids.get(p["developer_id"]), source_date, pid))
        conn.commit()
        rep.lines.append(f"Written: {len(named):,} developers, {len(linked):,} projects updated.")
    else:
        rep.lines.append("Dry run: nothing written. Add --apply to write.")
    return rep.render()

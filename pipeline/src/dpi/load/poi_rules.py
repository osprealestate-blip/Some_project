"""Which Nearby places are fit to show, by rule. The same rules are in web/lib/placeNames.ts (keep the lists in step).

Applied three ways: while reading a source file (`keep`), on rows already in the database (`dpi clean-pois`, which switches
rows off with `active = false` and never deletes), and on the website when it reads them.
"""
from __future__ import annotations

import json
import math
import re
from collections import defaultdict
from dataclasses import dataclass, field

from dpi.tidy_names import tidy_name

# A name that says only what kind of place it is.
GENERIC_NAMES = {
    "park", "school", "nursery", "kindergarten", "clinic", "hospital", "medical centre", "medical center", "pharmacy",
    "mall", "shopping mall", "supermarket", "gym", "cafe", "restaurant", "beach", "mosque", "unnamed", "unknown", "n/a",
}
NOT_A_SCHOOL = re.compile(r"\b(icademy|kinderopvang|smallsteps|leidsche|driving|medical cent(?:er|re)|enrichment|tuition)\b", re.I)
# Never a place of care, whatever else the name says: online services.
NOT_A_HEALTH_PLACE = re.compile(r"\b(telehealth|tele-health|telemedicine|tele-medicine|virtual|online|e-clinic|school|schools)\b", re.I)
# Shop words ("Gold", "Diamond", "Jewellery") rule a row out only when the name has no word that says it is a place of care:
# "Gold Trust Medical Centre" and "Black Diamond Dental Clinic" are real clinics, "Gold Souk Jewellery" is not.
SHOP_WORDS = re.compile(r"\b(jewel\w*|gold|diamonds?)\b", re.I)
CARE_WORDS = re.compile(r"\b(clinics?|medical|dental|dentist|hospital|polyclinic|diagnostic\w*|laborator\w*|pharmacy|physio\w*|health ?care)\b", re.I)
# A place that is plainly not in the UAE although its coordinates are: wrong data in the source (an OpenStreetMap node
# with a Dutch daycare copied onto a Dubai position). Foreign-language words for a school or daycare.
NOT_IN_UAE = re.compile(r"\b(kinderopvang|kinderdagverblijf|peuterspeelzaal|basisschool|buitenschoolse opvang|kindertagesst\w+|"
                        r"garderie|ecole maternelle|escuela infantil)\b", re.I)
# Source objects known to be wrong (OSM node 5505788221: a Dutch daycare with a Dutch postcode, placed in JVC).
BAD_SOURCE_IDS = {"node/5505788221"}
_DUTCH_POSTCODE = re.compile(r"^\d{4}\s?[A-Z]{2}$")


def is_not_a_health_place(name: str) -> bool:
    return bool(NOT_A_HEALTH_PLACE.search(name) or (SHOP_WORDS.search(name) and not CARE_WORDS.search(name)))


def osm_tags_not_uae(tags: dict) -> bool:
    """True when the OSM tags themselves say the object is outside the UAE (country other than AE, or a Dutch-style postcode)."""
    country = (tags.get("addr:country") or "").strip().upper()
    return bool((country and country != "AE") or _DUTCH_POSTCODE.match((tags.get("addr:postcode") or "").strip().upper()))


# A health row from the DHA file counts only when its category or name says it is a place of care.
HEALTH_WORDS = re.compile(
    r"hospital|clinic|medical|dental|dentist|polyclinic|diagnostic|laborator|\blab\b|health|physio|dermat|ortho|"
    r"optic|\beye\b|\bent\b|maternity|rehab|radiolog|pharmac|care cent|day surg|\bivf\b|fertility|paed|pediat|cardio|"
    r"urgent|doctor|surgery|wellness cent", re.I)

# Same name and kind within this many metres is one place held twice (a rounded KHDA position and an exact OSM one,
# a building outline and its entrance). Kinds with several real branches only merge at the same spot.
SAME_PLACE_M = {"school": 2500, "hospital": 2500, "mall": 2000, "park": 2000, "beach": 2000, "metro": 600, "tram": 600}
SAME_SPOT_M = 150
MERGE_ATTRS = ("rating", "curriculum", "grades")


def norm(name: str) -> str:
    n = re.sub(r"[^a-z0-9؀-ۿ]+", " ", (name or "").lower()).strip()
    return n[4:] if n.startswith("the ") else n


# Words that do not tell two schools apart ("Victory Heights Primary School" is "Victory Heights School - Dubai").
_FILLER = {"school", "schools", "primary", "secondary", "nursery", "the", "international", "llc", "l", "c", "fz", "fze", "branch"}


def core_key(name: str) -> str:
    words = norm(name).split()
    if len(words) > 1 and words[-1] == "dubai":  # "Victory Heights School - Dubai"
        words = words[:-1]
    return " ".join(w for w in words if w not in _FILLER)


def is_generic(name: str) -> bool:
    return not (name or "").strip() or " ".join(name.lower().split()) in GENERIC_NAMES


def reject_reason(category: str, name: str) -> str | None:
    """Why a place is not shown, or None when it is fine. Rules, not a list of single places."""
    if is_generic(name):
        return "generic or empty name"
    if category == "school" and NOT_A_SCHOOL.search(name):
        return "not a school"
    if NOT_IN_UAE.search(name):
        return "not a place in the UAE"
    if category == "health" and is_not_a_health_place(name):
        return "not a place of care"
    return None


def keep(category: str, name: str) -> bool:
    """For the file readers: False for a row that should not be loaded at all."""
    return reject_reason(category, name) is None


def display_name(name: str) -> str:
    return tidy_name(name)


def _metres(a: tuple[float, float], b: tuple[float, float]) -> float:
    dy = (a[1] - b[1]) * 111_320.0
    dx = (a[0] - b[0]) * 111_320.0 * math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot(dx, dy)


@dataclass
class Row:
    id: int
    category: str
    sub: str | None
    name: str
    lng: float
    lat: float
    attributes: dict

    @property
    def approx(self) -> bool:
        return bool(self.attributes.get("approx_location"))

    @property
    def richness(self) -> int:
        return sum(1 for k in MERGE_ATTRS if self.attributes.get(k))


@dataclass
class Plan:
    off: dict[int, str] = field(default_factory=dict)      # id -> why it is switched off
    rename: dict[int, str] = field(default_factory=dict)   # id -> tidied display name
    merge: dict[int, dict] = field(default_factory=dict)   # kept id -> rating/curriculum it gains from its duplicate

    def render(self, total: int) -> str:
        by: dict[str, int] = defaultdict(int)
        for r in self.off.values():
            by[r] += 1
        lines = [f"{total:,} active places checked.", f"Switched off: {len(self.off):,}"]
        lines += [f"  {n:,} {r}" for r, n in sorted(by.items(), key=lambda kv: -kv[1])]
        lines += [f"Renamed (tidied display name): {len(self.rename):,}",
                  f"Kept places that gain a rating or curriculum from their duplicate: {len(self.merge):,}"]
        return "\n".join(lines)


def plan(rows: list[Row]) -> Plan:
    p = Plan()
    live: list[Row] = []
    for r in rows:
        why = reject_reason(r.category, r.name)
        if not why and r.attributes.get("osm_id") in BAD_SOURCE_IDS:
            why = "known wrong source object"
        if why:
            p.off[r.id] = why
        else:
            live.append(r)
    groups: dict[tuple, list[Row]] = defaultdict(list)
    for r in live:
        kind = "school" if r.category == "school" else (r.sub or "")
        groups[(r.category, kind, core_key(r.name) or norm(r.name))].append(r)
    for (_, kind, _n), g in groups.items():
        if len(g) < 2:
            continue
        reach = SAME_PLACE_M.get(kind, SAME_SPOT_M)
        g.sort(key=lambda r: (r.approx, -r.richness, r.id))  # kept: exact position, then rated, then oldest row
        kept: list[Row] = []
        for r in g:
            twin = next((k for k in kept
                         if _metres((k.lng, k.lat), (r.lng, r.lat)) <= reach + (1500 if (r.approx or k.approx) else 0)), None)
            if twin is None:
                kept.append(r)
                continue
            p.off[r.id] = "same place listed twice"
            gain = {a: v for a, v in r.attributes.items() if a in MERGE_ATTRS and not twin.attributes.get(a)}
            if gain:
                p.merge.setdefault(twin.id, {}).update(gain)
    for r in live:
        if r.id not in p.off:
            new = display_name(r.name)
            if new != r.name:
                p.rename[r.id] = new
    return p


def apply_plan(conn, pl: Plan) -> None:
    with conn.cursor() as cur:
        for i, why in pl.off.items():
            cur.execute("update pois set active = false, attributes = attributes || %s::jsonb where id = %s",
                        (json.dumps({"off_reason": why}), i))
        for i, new in pl.rename.items():
            cur.execute("update pois set attributes = case when attributes ? 'raw_name' then attributes "
                        "else attributes || jsonb_build_object('raw_name', name) end, name = %s where id = %s", (new, i))
        for i, gain in pl.merge.items():
            cur.execute("update pois set attributes = attributes || %s::jsonb where id = %s", (json.dumps(gain), i))
    conn.commit()


def clean(conn, apply: bool = False) -> str:
    """Check every active place against the rules. A dry run unless `apply`. Safe to repeat."""
    with conn.cursor() as cur:
        cur.execute("select id, category, subcategory, name, attributes, ST_X(geom), ST_Y(geom) from pois where active")
        rows = [Row(i, c, s, n, float(x), float(y), a or {}) for i, c, s, n, a, x, y in cur.fetchall()]
    pl = plan(rows)
    out = pl.render(len(rows))
    if apply:
        apply_plan(conn, pl)
        out += "\nApplied."
    else:
        out += "\nDry run: nothing changed. Add --apply to save."
    return out

"""Display-name tidying that works from the stored text alone, so it can run on names already in the database.

Fixes the things the title-casing of ALL-CAPS DLD names breaks: "TFG" -> "Tfg", "WHARF II" -> "Wharf Ii", and
names that are really a URL slug ("springs-phase-2"). Only names that look broken are touched; a name with its own
mixed case ("DAMAC Hills", "Marina Gate 2") is left as it is.
"""
from __future__ import annotations

import re

# Roman numerals that end up as "Ii", "Iii" ... after title-casing. "I", "V", "X", "Vi", "Xi" are left (words or ambiguous).
_ROMAN = {"ii", "iii", "iv", "vii", "viii", "ix", "xii"}
# Short words with no vowel that are real words, not initials.
_NOT_INITIALS = {"st", "nd", "rd", "th", "mr", "mrs", "ms", "dr", "mt", "pl", "rd.", "sq", "ct", "ft", "ltd", "pvt"}
_NO_VOWEL = re.compile(r"^[bcdfghjklmnpqrstvwxz]{2,4}$", re.I)
_SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)+$")


def _fix_word(w: str) -> str:
    core = w.strip("()[]{},.:;")
    if not core:
        return w
    low = core.lower()
    # Only words in plain Title Case ("Tfg", "Ii"): a word already in capitals or mixed case was written that way on purpose.
    if core != core[:1].upper() + core[1:].lower():
        return w
    if low in _ROMAN:
        return w.replace(core, core.upper())
    if _NO_VOWEL.match(core) and low not in _NOT_INITIALS and len(core) >= 2:
        return w.replace(core, core.upper())
    return w


def tidy_name(name: str) -> str:
    """The name as it should be shown. Idempotent."""
    n = " ".join((name or "").split())
    if _SLUG.match(n):  # "springs-phase-2"
        n = " ".join(p.capitalize() if not p.isdigit() else p for p in n.split("-"))
    elif n.isupper() and len(n) > 4:  # "JOHANNESBURG" shouted in the source
        n = " ".join(w if w.isdigit() else w[:1] + w[1:].lower() for w in n.split())
    return " ".join(_fix_word(w) for w in n.split())


# Columns with a display name. The slug (the page URL) is never changed.
TARGETS = [("buildings", "name_en"), ("villa_clusters", "name")]


def run(conn, apply: bool = False) -> str:
    """Tidy the display names already stored. A dry run unless `apply`. Safe to repeat."""
    lines: list[str] = []
    with conn.cursor() as cur:
        for table, col in TARGETS:
            cur.execute(f"select id, {col} from {table}")
            changes = [(i, n, tidy_name(n)) for i, n in cur.fetchall() if n and tidy_name(n) != n]
            lines.append(f"{table}.{col}: {len(changes):,} names to tidy")
            lines += [f"  {old!r} -> {new!r}" for _, old, new in changes[:15]]
            if apply:
                cur.executemany(f"update {table} set {col} = %s where id = %s", [(new, i) for i, _, new in changes])
    if apply:
        conn.commit()
        lines.append("Applied.")
    else:
        lines.append("Dry run: nothing changed. Add --apply to save.")
    return "\n".join(lines)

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
# Acronyms that stay in capitals when a whole name is shouted in the source ("DAMAC" must not become "Damac").
KNOWN_UPPER = {"DAMAC", "DIFC", "DIP", "DSO", "JVC", "JLT", "JBR", "JVT", "JAFZA", "IMPZ", "UAE", "LLC", "FZE", "FZCO", "FZ",
               "DMCC", "DHCC", "DWTC", "DEWA", "RTA", "KHDA", "DHA", "MBR", "MBZ", "MAG", "ICD", "TECOM", "DLRC", "TFG", "OIA"}
_SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)+$")


def _keeps_caps(w: str) -> bool:
    """In a shouted name, a word that is an initialism and must stay in capitals: known acronyms, "L.L.C", "(E)", "A1"."""
    core = w.strip("()[]{},:;")
    letters = re.sub(r"[^A-Za-z]", "", core)
    return core.upper() in KNOWN_UPPER or "." in core or len(letters) <= 1 or (any(c.isdigit() for c in core) and bool(letters))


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


def _all_kept(n: str) -> bool:
    return all(w.isdigit() or _keeps_caps(w) for w in n.split())


def tidy_name(name: str) -> str:
    """The name as it should be shown. Idempotent."""
    n = " ".join((name or "").split())
    if _SLUG.match(n):  # "springs-phase-2"
        n = " ".join(p.capitalize() if not p.isdigit() else p for p in n.split("-"))
    elif n.isupper() and (len(n) > 4 or n in KNOWN_UPPER) and not _all_kept(n):  # "JOHANNESBURG" shouted in the source
        n = " ".join(w if w.isdigit() or _keeps_caps(w) else w[:1] + w[1:].lower() for w in n.split())
    return " ".join(_fix_word(w) for w in n.split())


# Columns with a display name. The slug (the page URL) is never changed.
TARGETS = [("buildings", "name_en"), ("villa_clusters", "name")]


def run(conn, apply: bool = False) -> str:
    """Tidy the display names already stored. A dry run unless `apply`. Safe to repeat.
    Every changed name is first copied to `name_tidy_log` (migration 0020), so `undo` can put it back."""
    lines: list[str] = []
    with conn.cursor() as cur:
        for table, col in TARGETS:
            cur.execute(f"select id, {col} from {table}")
            changes = [(i, n, tidy_name(n)) for i, n in cur.fetchall() if n and tidy_name(n) != n]
            lines.append(f"{table}.{col}: {len(changes):,} names to tidy")
            lines += [f"  {old!r} -> {new!r}" for _, old, new in changes[:15]]
            if apply:
                cur.executemany("insert into name_tidy_log (tbl, col, row_id, original, tidied) values (%s, %s, %s, %s, %s)",
                                [(table, col, i, old, new) for i, old, new in changes])
                cur.executemany(f"update {table} set {col} = %s where id = %s", [(new, i) for i, _, new in changes])
    if apply:
        conn.commit()
        lines.append("Applied. Originals are in name_tidy_log; undo with: dpi tidy-names --undo")
    else:
        lines.append("Dry run: nothing changed. Add --apply to save.")
    return "\n".join(lines)


def undo(conn, apply: bool = False) -> str:
    """Put back the original name of every row that still shows the tidied name from the log. A dry run unless `apply`."""
    lines: list[str] = []
    with conn.cursor() as cur:
        for table, col in TARGETS:
            cur.execute(f"""select l.row_id, l.original, l.tidied from name_tidy_log l
                             join {table} t on t.id = l.row_id and t.{col} = l.tidied
                            where l.tbl = %s and l.col = %s
                              and l.id = (select max(id) from name_tidy_log m where m.tbl = l.tbl and m.col = l.col and m.row_id = l.row_id)""",
                        (table, col))
            back = cur.fetchall()
            lines.append(f"{table}.{col}: {len(back):,} names to put back")
            lines += [f"  {tidied!r} -> {orig!r}" for _, orig, tidied in back[:15]]
            if apply:
                cur.executemany(f"update {table} set {col} = %s where id = %s", [(o, i) for i, o, _ in back])
    if apply:
        conn.commit()
        lines.append("Undone.")
    else:
        lines.append("Dry run: nothing changed. Add --apply to save.")
    return "\n".join(lines)

from dpi.load import poi_rules as r
from dpi.load.pois import read_osm
from dpi.tidy_names import tidy_name


def test_generic_and_mislabelled_names_are_rejected():
    assert r.reject_reason("lifestyle", "Park")
    assert r.reject_reason("school", " School ")
    assert r.reject_reason("school", "Icademy")
    assert r.reject_reason("health", "Al Majid Jewellery")
    assert r.reject_reason("health", "Aster Telehealth")
    assert r.reject_reason("lifestyle", "Marina Walk Park") is None
    assert r.reject_reason("health", "Golden Sands Medical Centre") is None


def test_osm_unnamed_parks_and_schools_are_not_loaded_and_named_ones_are():
    osm = {"elements": [
        {"type": "node", "id": 1, "lat": 25.1, "lon": 55.2, "tags": {"leisure": "park"}},
        {"type": "node", "id": 2, "lat": 25.1, "lon": 55.2, "tags": {"leisure": "park", "name": "Park"}},
        {"type": "node", "id": 3, "lat": 25.1, "lon": 55.2, "tags": {"amenity": "school", "name": "Icademy"}},
        {"type": "node", "id": 4, "lat": 25.1, "lon": 55.2, "tags": {"leisure": "park", "name": "Safa Park"}},
        {"type": "node", "id": 5, "lat": 25.1, "lon": 55.2, "tags": {"highway": "bus_stop"}},
    ]}
    assert [(p.subcategory, p.name) for p in read_osm(osm)] == [("park", "Safa Park"), ("bus", "Bus stop")]


def _row(i, name, lng, lat, cat="school", sub="school", **attrs):
    return r.Row(i, cat, sub, name, lng, lat, attrs)


def test_duplicate_school_keeps_the_exact_position_and_borrows_the_rating():
    khda = _row(1, "Victory Heights Primary School", 55.20, 25.05, approx_location=True, rating="Good", curriculum="UK")
    osm = _row(2, "Victory Heights Primary School", 55.2085, 25.0561)
    pl = r.plan([khda, osm])
    assert pl.off == {1: "same place listed twice"}
    assert pl.merge == {2: {"rating": "Good", "curriculum": "UK"}}


def test_same_name_far_apart_is_kept_for_branches_but_not_for_malls():
    a = _row(1, "Spinneys", 55.2, 25.0, "daily_needs", "supermarket")
    b = _row(2, "Spinneys", 55.25, 25.05, "daily_needs", "supermarket")
    assert not r.plan([a, b]).off
    m1 = _row(3, "The Dubai Mall", 55.279, 25.198, "lifestyle", "mall")
    m2 = _row(4, "Dubai Mall", 55.282, 25.197, "lifestyle", "mall")
    assert r.plan([m1, m2]).off == {4: "same place listed twice"}


def test_tidy_name():
    assert tidy_name("Tfg") == "TFG"
    assert tidy_name("Wharf Ii") == "Wharf II"
    assert tidy_name("springs-phase-2") == "Springs Phase 2"
    assert tidy_name("JOHANNESBURG") == "Johannesburg"
    assert tidy_name("DAMAC Hills") == "DAMAC Hills"
    assert tidy_name("St Regis Tower") == "St Regis Tower"
    assert tidy_name(tidy_name("Tfg Ii")) == "TFG II"


def test_real_clinics_with_a_shop_word_stay_and_shops_go():
    assert r.reject_reason("health", "Gold Trust Medical Center") is None
    assert r.reject_reason("health", "Black Diamond Dental Clinic") is None
    assert r.reject_reason("health", "Diamond Jewellery Trading")
    assert r.reject_reason("health", "Virtual Medical Clinic")


def test_a_foreign_daycare_placed_in_dubai_is_dropped():
    assert r.reject_reason("school", "Kinderopvang smallsteps leidsche rijn") == "not a place in the UAE"
    osm = {"elements": [
        {"type": "node", "id": 5505788221, "lat": 25.049, "lon": 55.19, "tags": {"amenity": "school", "name": "Smallsteps"}},
        {"type": "node", "id": 7, "lat": 25.05, "lon": 55.19, "tags": {"amenity": "school", "name": "X School", "addr:postcode": "3452 CZ"}},
        {"type": "node", "id": 8, "lat": 25.05, "lon": 55.19, "tags": {"amenity": "school", "name": "Y School", "addr:country": "NL"}},
        {"type": "node", "id": 9, "lat": 25.05, "lon": 55.19, "tags": {"amenity": "school", "name": "Z School", "addr:country": "AE"}},
    ]}
    assert [p.name for p in read_osm(osm)] == ["Z School"]


def test_known_bad_source_object_is_switched_off_by_clean_pois():
    bad = r.Row(1, "school", "school", "Little Nursery", 55.19, 25.049, {"osm_id": "node/5505788221"})
    assert r.plan([bad]).off == {1: "known wrong source object"}


def test_same_school_under_two_spellings_is_one_place():
    a = _row(1, "Victory Heights Primary School", 55.2085, 25.0561)
    b = _row(2, "Victory Heights School - Dubai", 55.2090, 25.0565)
    assert len(r.plan([a, b]).off) == 1


def test_tidy_name_keeps_acronyms_and_initials():
    assert tidy_name("L.L.C") == "L.L.C"
    assert tidy_name("NAVITAS (E)") == "Navitas (E)"
    assert tidy_name("DAMAC") == "DAMAC"
    assert tidy_name("JOHANNESBURG") == "Johannesburg"


def test_tidy_names_logs_originals_and_can_undo():
    class Cur:
        def __init__(self, db): self.db = db; self.last = []
        def __enter__(self): return self
        def __exit__(self, *a): pass
        def execute(self, sql, params=None):
            self.last = []
            if sql.startswith("select id,"):
                t = sql.split(" from ")[1].strip()
                self.last = list(self.db[t].items())
            elif "from name_tidy_log" in sql:
                t = params[0]
                self.last = [(i, o, n) for (tt, i, o, n) in self.db["log"] if tt == t and self.db[t].get(i) == n]
        def executemany(self, sql, rows):
            if sql.startswith("insert into name_tidy_log"):
                self.db["log"] += [(t, i, o, n) for t, c, i, o, n in rows]
            else:
                t = sql.split()[1]
                for new, i in rows: self.db[t][i] = new
        def fetchall(self): return self.last
    class Conn:
        def __init__(self, db): self.db = db
        def cursor(self): return Cur(self.db)
        def commit(self): pass
    from dpi import tidy_names
    db = {"buildings": {1: "Tfg", 2: "Sky Gardens"}, "villa_clusters": {}, "log": []}
    tidy_names.run(Conn(db), apply=True)
    assert db["buildings"] == {1: "TFG", 2: "Sky Gardens"} and db["log"] == [("buildings", 1, "Tfg", "TFG")]
    tidy_names.undo(Conn(db), apply=True)
    assert db["buildings"][1] == "Tfg"

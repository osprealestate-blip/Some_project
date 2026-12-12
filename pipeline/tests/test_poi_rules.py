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

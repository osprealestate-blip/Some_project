from dpi.importers import plot_facts as pf
from dpi.names import CommunityRef, CommunityResolver

HEAD = "area_name_en,land_number,is_free_hold,actual_area\n"


def resolver():
    return CommunityResolver([CommunityRef(1, "Marsa Dubai", None)])


def test_single_plot_gives_tenure_and_area(tmp_path):
    f = tmp_path / "l.csv"
    f.write_text(HEAD + "Marsa Dubai,162,1,5000.5\n")
    plots, nc = pf.read_land_registry(f, resolver())
    p = plots[(1, "162")]
    assert p.tenure == "freehold" and p.area == 5000.5 and nc == 0


def test_subplots_give_no_area_and_disagreement_gives_no_tenure(tmp_path):
    f = tmp_path / "l.csv"
    f.write_text(HEAD + "Marsa Dubai,7,1,100\nMarsa Dubai,7,0,200\n")
    p = pf.read_land_registry(f, resolver())[0][(1, "7")]
    assert p.tenure is None and p.area is None


def test_absurd_area_and_unknown_community(tmp_path):
    f = tmp_path / "l.csv"
    f.write_text(HEAD + "Marsa Dubai,9,0,2631387198\nNowhere,1,1,10\n")
    plots, nc = pf.read_land_registry(f, resolver())
    assert plots[(1, "9")].tenure == "non_freehold" and plots[(1, "9")].area is None and nc == 1


def test_elevators_only_positive(tmp_path):
    f = tmp_path / "b.csv"
    f.write_text("property_id,elevators\n1,4\n2,0\n3,\n")
    assert pf.read_elevators(f) == {"1": 4}

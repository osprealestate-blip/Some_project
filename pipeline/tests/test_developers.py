from dpi.importers.developers import bridge, load_aliases, parse_projects, parse_register
from dpi.names import CommunityRef, CommunityResolver

RES = CommunityResolver([CommunityRef(1, "Business Bay", None)])


def prow(num, dev, mid, mname):
    return {"project_number": num, "developer_id": dev, "master_developer_id": mid, "master_developer_name": mname}


def test_id_named_only_when_it_is_also_a_master_with_one_name():
    projects, names, dropped = parse_projects([prow("1", "10", "10", "نخيل"), prow("2", "20", "10", "نخيل"), prow("3", "30", "40", "أ"), prow("4", "50", "40", "ب")])
    assert names == {"10": "نخيل"} and dropped == 1          # 40 has two names: left unnamed
    assert projects["2"]["developer_id"] == "20" and "20" not in names   # sub-developer 20 stays unnamed


def test_register_names_ids_by_common_headers():
    assert parse_register([{"Developer_Number": "20", "Developer_Name_AR": "عزيزي"}, {"developer_id": "", "developer_name": "x"}]) == {"20": "عزيزي"}


def test_bridge_needs_one_dominant_project_number():
    sales = [{"project_number": "1", "project_name_en": "Tower A", "area_name_en": "Business Bay"}] * 9 + \
            [{"project_number": "2", "project_name_en": "Tower A", "area_name_en": "Business Bay"}] + \
            [{"project_number": "1", "project_name_en": "Tower B", "area_name_en": "Business Bay"},
             {"project_number": "2", "project_name_en": "Tower B", "area_name_en": "Business Bay"}]
    out, st = bridge(sales, RES, {"1", "2"})
    assert out == {("tower a", 1): "1"} and st["ambiguous"] == 1


def test_proposed_aliases_are_ignored(tmp_path):
    f = tmp_path / "a.csv"
    f.write_text("dld_developer_id,name_en,slug,status,note\n1,A,a,proposed,\n2,B,b,reviewed,\n")
    assert list(load_aliases(f)) == ["2"]

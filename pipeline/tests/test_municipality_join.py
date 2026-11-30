from dpi.importers import municipality_join as mj


def test_pid_strips_decimal():
    assert mj.pid("153345.00") == "153345" and mj.pid("4240170") == "4240170" and mj.pid(None) == ""


def test_summary_keeps_live_multi_storey_and_drops_future_years(tmp_path):
    f = tmp_path / "s.csv"
    f.write_text("building_id,parcel_id,building_type_english,building_status_english,building_construction_year\n"
                 "1,10,Multi Storey,Permit Delivered,2015.00\n"
                 "2,10,Multi Storey,Building Cancelled,2016.00\n"
                 "3,10,Investment Villa,New,2010.00\n"
                 "4,11,Multi Storey,New,2036.00\n")
    out = mj.read_summary(f)
    assert out["10"].buildings == [("1", 2015)] and out["11"].buildings == [("4", None)]


def test_usage_decoding_and_agreement(tmp_path):
    lk = tmp_path / "l.csv"
    lk.write_text("usage_id,usage_description_english\n3.00,Resedential\n9.00,Hotel Apartment\n12.00,Outdoor Services\n")
    u = tmp_path / "u.csv"
    u.write_text("building_id,usage_id\n1.00,3\n1.00,12\n2.00,3\n3.00,9\n")
    use = mj.read_usages([u], mj.read_usage_lookup(lk))
    assert mj.main_uses(["1", "2"], use) == frozenset({"Residential"})
    assert mj.main_uses(["1", "3"], use) is None  # disagree: left empty
    assert mj.main_uses(["9"], use) is None  # no usage rows

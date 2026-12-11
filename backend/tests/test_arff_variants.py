from app.services.datasets import read_frame


def test_official_supermarket_total_excluded_and_inline_comments_supported(tmp_path):
    source = tmp_path / "supermarket.arff"
    source.write_text(
        "@relation supermarket\n@attribute 'Milk' { t}\n@attribute 'Bread' { t}\n@attribute 'total' { low, high} % low < 100\n@data\nt,t,high\nt,?,low\n"
    )
    frame = read_frame(source)
    assert len(frame) == 3
    assert set(frame.product_name) == {"Milk", "Bread"}
    assert frame.attrs["excluded_arff_attributes"] == ["total"]


def test_transaction_line_item_arff(tmp_path):
    source = tmp_path / "lines.arff"
    source.write_text(
        "@relation sales\n@attribute transaction_id string\n@attribute product_name string\n@attribute quantity numeric\n@data\n'T1','Milk',2\n'T1','Bread',1\n"
    )
    frame = read_frame(source)
    assert frame.iloc[0].transaction_id == "T1"
    assert frame.iloc[0].quantity == 2


def test_percent_sign_inside_quoted_product_is_preserved(tmp_path):
    source = tmp_path / "quoted.arff"
    source.write_text(
        "@relation sales\n@attribute '100% Juice' {t} % comment\n@data\nt\n"
    )
    assert read_frame(source).iloc[0].product_name == "100% Juice"

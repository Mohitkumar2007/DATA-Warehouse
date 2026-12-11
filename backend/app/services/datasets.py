import hashlib
import json
from pathlib import Path
import re
import numpy as np
import pandas as pd
import arff
import zipfile
from xlrd.biffh import XLRDError
from sqlalchemy.orm import Session
from app.core.config import settings
from app.models import Dataset, uid

CATEGORIES = {
    "Groceries": [
        "Rice",
        "Cooking Oil",
        "Pasta",
        "Pasta Sauce",
        "Sugar",
        "Flour",
        "Lentils",
        "Salt",
        "Oats",
        "Cereal",
    ],
    "Dairy": [
        "Milk",
        "Butter",
        "Cheese",
        "Yogurt",
        "Cream",
        "Paneer",
        "Ghee",
        "Buttermilk",
        "Cream Cheese",
        "Greek Yogurt",
    ],
    "Beverages": [
        "Tea",
        "Coffee",
        "Orange Juice",
        "Apple Juice",
        "Mineral Water",
        "Cola",
        "Green Tea",
        "Cocoa",
        "Lemonade",
        "Sparkling Water",
    ],
    "Snacks": [
        "Chips",
        "Cookies",
        "Popcorn",
        "Crackers",
        "Peanuts",
        "Almonds",
        "Chocolate",
        "Granola Bar",
        "Pretzels",
        "Trail Mix",
    ],
    "Personal Care": [
        "Shampoo",
        "Conditioner",
        "Soap",
        "Toothpaste",
        "Toothbrush",
        "Face Wash",
        "Lotion",
        "Deodorant",
        "Hand Wash",
        "Sunscreen",
    ],
    "Household Essentials": [
        "Detergent",
        "Dish Soap",
        "Sponges",
        "Paper Towels",
        "Tissues",
        "Garbage Bags",
        "Floor Cleaner",
        "Bleach",
        "Foil",
        "Batteries",
    ],
    "Fruits and Vegetables": [
        "Apples",
        "Bananas",
        "Oranges",
        "Tomatoes",
        "Potatoes",
        "Onions",
        "Carrots",
        "Spinach",
        "Broccoli",
        "Cucumber",
    ],
    "Bakery": [
        "Bread",
        "Buns",
        "Croissant",
        "Bagel",
        "Muffin",
        "Cake",
        "Pita",
        "Sourdough",
        "Jam",
        "Donut",
    ],
    "Frozen Foods": [
        "Frozen Peas",
        "Frozen Corn",
        "Ice Cream",
        "Frozen Pizza",
        "Frozen Berries",
        "Frozen Fries",
        "Frozen Spinach",
        "Frozen Nuggets",
        "Frozen Dumplings",
        "Frozen Beans",
    ],
    "Stationery": [
        "Notebook",
        "Pen",
        "Pencil",
        "Eraser",
        "Ruler",
        "Marker",
        "Stapler",
        "Glue",
        "Tape",
        "Highlighter",
    ],
}
FIELDS = [
    "transaction_id",
    "transaction_date",
    "customer_id",
    "store_id",
    "product_id",
    "product_name",
    "category",
    "subcategory",
    "quantity",
    "unit_price",
    "discount",
    "customer_name",
    "age_group",
    "location",
    "store_name",
    "city",
    "region",
]
ALIASES = {
    "invoiceno": "transaction_id",
    "invoice": "transaction_id",
    "invoiceid": "transaction_id",
    "transactionid": "transaction_id",
    "invoicedate": "transaction_date",
    "transactiondate": "transaction_date",
    "date": "transaction_date",
    "customerid": "customer_id",
    "storeid": "store_id",
    "stockcode": "product_id",
    "productid": "product_id",
    "description": "product_name",
    "product": "product_name",
    "productname": "product_name",
    "unitprice": "unit_price",
    "price": "unit_price",
    "qty": "quantity",
    "country": "location",
}


def detect_mapping(columns):
    result = {}
    for column in columns:
        compact = re.sub(r"[^a-z0-9]", "", str(column).lower())
        target = ALIASES.get(compact)
        if target is None:
            target = next((f for f in FIELDS if f.replace("_", "") == compact), None)
        if target:
            result[target] = str(column)
    return result


def read_frame(path: str | Path) -> pd.DataFrame:
    path = Path(path)
    suffix = path.suffix.lower()
    if suffix == ".csv":
        frame = pd.read_csv(path, dtype=str, keep_default_na=True, encoding="utf-8-sig")
    elif suffix in (".xlsx", ".xls"):
        if suffix == ".xlsx":
            import zipfile

            with zipfile.ZipFile(path) as archive:
                if (
                    sum(info.file_size for info in archive.infolist())
                    > 500 * 1024 * 1024
                ):
                    raise ValueError("Excel uncompressed content exceeds 500 MB")
        frame = pd.read_excel(path, dtype=str)
    elif suffix == ".arff":
        with path.open(encoding="utf-8-sig") as stream:
            # liac-arff does not accept WEKA's trailing inline comments.
            lines = []
            for line in stream:
                quote = None
                escaped = False
                for index, char in enumerate(line):
                    if escaped:
                        escaped = False
                    elif char == "\\":
                        escaped = True
                    elif quote:
                        if char == quote:
                            quote = None
                    elif char in ("'", '"'):
                        quote = char
                    elif char == "%":
                        line = line[:index] + "\n"
                        break
                lines.append(line)
            try:
                document = arff.loads("".join(lines))
            except arff.ArffException as exc:
                raise ValueError(f"Invalid ARFF: {exc}") from exc
        attrs = document["attributes"]
        if len(attrs) > 5000:
            raise ValueError("ARFF exceeds 5,000 attributes")
        mapping = detect_mapping([name for name, _ in attrs])
        if "transaction_id" in mapping and (
            {"product_id", "product_name"} & mapping.keys()
        ):
            frame = pd.DataFrame(document["data"], columns=[name for name, _ in attrs])
            return frame
        excluded = []
        product_attributes = []
        for offset, (name, domain) in enumerate(attrs):
            # The official supermarket dataset contains an ordinal basket-total
            # class. It is not a product or a price and is explicitly excluded.
            if (
                document["relation"].lower() == "supermarket"
                and name == "total"
                and domain == ["low", "high"]
            ):
                excluded.append(name)
                continue
            if not isinstance(domain, list) or not set(
                str(v).lower() for v in domain
            ) <= {"t", "f", "0", "1", "yes", "no", "true", "false"}:
                raise ValueError(
                    f"ARFF attribute {name!r} is not a presence indicator. Upload a basket ARFF with nominal binary/unary product attributes only; remove metadata/class columns."
                )
            product_attributes.append((offset, name))
        records = []
        for index, row in enumerate(document["data"]):
            for offset, name in product_attributes:
                value = (
                    row.get(offset, attrs[offset][1][0])
                    if isinstance(row, dict)
                    else row[offset]
                )
                if value is not None and str(value).lower() in {
                    "t",
                    "1",
                    "yes",
                    "true",
                }:
                    records.append(
                        {
                            "transaction_id": f"ARFF-{index + 1:08}",
                            "product_id": str(name),
                            "product_name": str(name),
                        }
                    )
        frame = pd.DataFrame(
            records, columns=["transaction_id", "product_id", "product_name"]
        )
        frame.attrs["all_transaction_ids"] = [
            f"ARFF-{i + 1:08}" for i in range(len(document["data"]))
        ]
        frame.attrs["excluded_arff_attributes"] = excluded
    else:
        raise ValueError("Supported formats: CSV, XLSX, XLS, ARFF")
    if len(frame) > 2000000 or len(frame.columns) > 5000:
        raise ValueError("Dataset exceeds two million line items or 5,000 columns")
    if frame.empty:
        raise ValueError("Dataset contains no product records")
    frame.columns = [str(c).strip() for c in frame.columns]
    return frame


def profile_frame(frame):
    return {
        "excluded_arff_attributes": frame.attrs.get("excluded_arff_attributes", []),
        "records": len(frame),
        "columns": [
            {
                "name": c,
                "missing": int(frame[c].isna().sum()),
                "unique": int(frame[c].nunique()),
                "dtype": str(frame[c].dtype),
            }
            for c in frame
        ],
        "duplicates": int(frame.duplicated().sum()),
        "preview": json.loads(
            frame.head(15).to_json(orient="records", date_format="iso")
        ),
    }


def register_dataset(
    db: Session, path: Path, name: str, source: str, synthetic=False, seed=None
):
    try:
        frame = read_frame(path)
    except (OSError, zipfile.BadZipFile, XLRDError) as exc:
        raise ValueError(f"Unable to parse uploaded dataset: {exc}") from exc
    dataset = Dataset(
        name=name[:200],
        source=source,
        synthetic=synthetic,
        seed=seed,
        filename=path.name,
        file_path=str(path.resolve()),
        checksum=hashlib.sha256(path.read_bytes()).hexdigest(),
        columns=list(frame.columns),
        mapping=detect_mapping(frame.columns),
        profile=profile_frame(frame),
    )
    db.add(dataset)
    db.commit()
    return dataset


def generate_dataset(
    db: Session, name="Retail universe · Synthetic", transactions=10000, seed=42
):
    dataset_label = name
    rng = np.random.default_rng(seed)
    products = [
        (f"P{i + 1:03}", name, category, round(float(rng.uniform(20, 280)), 2))
        for i, (category, name) in enumerate(
            (cat, n) for cat, names in CATEGORIES.items() for n in names
        )
    ]
    by_name = {p[1]: p for p in products}
    names = list(by_name)
    pairs = [
        ("Bread", "Butter"),
        ("Milk", "Cereal"),
        ("Tea", "Sugar"),
        ("Rice", "Cooking Oil"),
        ("Shampoo", "Conditioner"),
        ("Pasta", "Pasta Sauce"),
    ]
    records = []
    for i in range(transactions):
        chosen = set(rng.choice(names, int(rng.integers(2, 7)), replace=False).tolist())
        for a, b in pairs:
            if rng.random() < 0.17:
                chosen.add(a)
                if rng.random() < 0.86:
                    chosen.add(b)
        day = i % 365
        stamp = pd.Timestamp("2025-01-01") + pd.Timedelta(
            days=day, hours=int(rng.integers(8, 22)), minutes=int(rng.integers(60))
        )
        store = i % 5
        for name in sorted(chosen):
            pid, _, category, price = by_name[name]
            records.append(
                {
                    "transaction_id": f"T{i + 1:06}",
                    "transaction_date": stamp.isoformat(),
                    "customer_id": f"C{i % 1000 + 1:04}",
                    "store_id": f"S{store + 1:03}",
                    "product_id": pid,
                    "product_name": name,
                    "category": category,
                    "quantity": int(rng.choice([1, 2, 3], p=[0.72, 0.23, 0.05])),
                    "unit_price": price,
                    "discount": 0,
                    "customer_name": f"Synthetic Customer {i % 1000 + 1}",
                    "age_group": ["18–25", "26–40", "41–60", "60+"][i % 4],
                    "location": "Synthetic region",
                    "store_name": [
                        "Central Market",
                        "Riverside",
                        "North Avenue",
                        "Lakeside",
                        "West End",
                    ][store],
                    "city": ["Bengaluru", "Mumbai", "Pune", "Hyderabad", "Chennai"][
                        store
                    ],
                    "region": ["South", "West", "West", "South", "South"][store],
                }
            )
    path = settings.data_dir / "synthetic" / f"{uid()}.csv"
    pd.DataFrame(records).to_csv(path, index=False)
    return register_dataset(
        db, path, dataset_label, "Deterministic synthetic generator", True, seed
    )

from io import BytesIO
import json
from xml.sax.saxutils import escape
import pandas as pd
from sqlalchemy import select
from app.models import (
    Dataset,
    MiningRun,
    AssociationRule,
    FrequentItemset,
    AlgorithmComparison,
    DimProduct,
)
from app.services.serialization import serialize
from app.recommendations.engine import latest_run


def safe_cell(value):
    if isinstance(value, str) and value.startswith(("=", "+", "-", "@", "\t", "\r")):
        return "'" + value
    return value


def report_data(db, dataset_id, run_id=None):
    dataset = db.get(Dataset, dataset_id)
    run = db.get(MiningRun, run_id) if run_id else latest_run(db, dataset_id)
    if run and (run.dataset_id != dataset_id or run.status != "completed"):
        raise ValueError("Report requires a completed run in the selected dataset")
    rules = (
        [
            serialize(r)
            for r in db.scalars(
                select(AssociationRule)
                .where(AssociationRule.run_id == run.id)
                .order_by(AssociationRule.lift.desc())
            )
        ]
        if run
        else []
    )
    itemsets = (
        [
            serialize(i)
            for i in db.scalars(
                select(FrequentItemset).where(FrequentItemset.run_id == run.id)
            )
        ]
        if run
        else []
    )
    comparisons = [
        serialize(c)
        for c in db.scalars(
            select(AlgorithmComparison).where(
                AlgorithmComparison.dataset_id == dataset_id,
                AlgorithmComparison.status == "completed",
            )
        )
    ]
    provenance = {
        "project": "Intelligent Market Basket Analysis and Product Recommendation System for Retail Stores Using WEKA",
        "dataset": dataset.name,
        "source": dataset.source,
        "synthetic": dataset.synthetic,
        "seed": dataset.seed,
        "source_sha256": dataset.checksum,
        "run_id": run.id if run else None,
        "algorithm": run.algorithm if run else None,
        "weka_version": run.weka_version if run else None,
        "execution_date": run.finished_at.isoformat()
        if run and run.finished_at
        else None,
        "parameters": run.parameters if run else {},
        "quality": dataset.quality,
    }
    return provenance, run, rules, itemsets, comparisons


def export_report(db, dataset_id, format, run_id=None, include_raw=False):
    provenance, run, rules, itemsets, comparisons = report_data(db, dataset_id, run_id)
    product_names = {
        p.product_id: p.product_name
        for p in db.scalars(
            select(DimProduct).where(DimProduct.dataset_id == dataset_id)
        )
    }
    rows = []
    for rule in rules:
        rows.append(
            {
                **{
                    k: v
                    for k, v in provenance.items()
                    if k not in ("parameters", "quality")
                },
                **rule,
                "antecedent": " + ".join(rule["antecedent"]),
                "consequent": " + ".join(rule["consequent"]),
                "antecedent_names": " + ".join(
                    product_names.get(p, p) for p in rule["antecedent"]
                ),
                "consequent_names": " + ".join(
                    product_names.get(p, p) for p in rule["consequent"]
                ),
                "parameters": json.dumps(provenance["parameters"]),
                "weka_metrics": json.dumps(rule["weka_metrics"]),
            }
        )
    frame = (
        pd.DataFrame(rows).map(safe_cell)
        if rows
        else pd.DataFrame(
            [
                {
                    "status": "No completed rules available",
                    **{k: str(v) for k, v in provenance.items()},
                }
            ]
        ).map(safe_cell)
    )
    buffer = BytesIO()
    if format == "csv":
        return frame.to_csv(index=False).encode("utf-8-sig"), "text/csv"
    if format == "excel":
        with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
            frame.to_excel(writer, index=False, sheet_name="Association rules")
            pd.DataFrame(
                [
                    {
                        "field": k,
                        "value": safe_cell(
                            json.dumps(v) if isinstance(v, (dict, list)) else str(v)
                        ),
                    }
                    for k, v in provenance.items()
                ]
            ).to_excel(writer, index=False, sheet_name="Provenance and ETL")
            pd.DataFrame(itemsets).map(
                lambda v: safe_cell(json.dumps(v))
                if isinstance(v, (dict, list))
                else safe_cell(v)
            ).to_excel(writer, index=False, sheet_name="Frequent itemsets")
            comparison_rows = [
                r for c in comparisons for r in c["results"].get("rows", [])
            ]
            pd.DataFrame(comparison_rows).map(
                lambda v: json.dumps(v) if isinstance(v, (dict, list)) else safe_cell(v)
            ).to_excel(writer, index=False, sheet_name="Algorithm comparison")
            if include_raw and run:
                pd.DataFrame({"raw_weka_output": run.raw_output.splitlines()}).map(
                    safe_cell
                ).to_excel(writer, index=False, sheet_name="WEKA verification")
        return (
            buffer.getvalue(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib.units import inch
    from reportlab.platypus import (
        SimpleDocTemplate,
        Paragraph,
        Spacer,
        Image,
        PageBreak,
    )

    styles = getSampleStyleSheet()
    # Matplotlib ships redistributable DejaVu fonts: retain arrows, set union,
    # accented product names and infinite conviction in academic PDFs.
    import os
    from app.core.config import settings

    os.environ.setdefault(
        "MPLCONFIGDIR", str((settings.data_dir / "processed" / "mpl").resolve())
    )
    import matplotlib

    matplotlib.use("Agg")
    from pathlib import Path
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    fonts = Path(matplotlib.get_data_path()) / "fonts" / "ttf"
    pdfmetrics.registerFont(TTFont("BasketIQ", str(fonts / "DejaVuSans.ttf")))
    pdfmetrics.registerFont(TTFont("BasketIQBold", str(fonts / "DejaVuSans-Bold.ttf")))
    for style in styles.byName.values():
        style.fontName = "BasketIQ"
    for name in ("Title", "Heading1", "Heading2", "Heading3"):
        styles[name].fontName = "BasketIQBold"
    story = []

    def paragraph(text, style="Normal"):
        story.append(Paragraph(escape(str(text)), styles[style]))
        story.append(Spacer(1, 8))

    paragraph("BasketIQ | Retail Intelligence", "Title")
    paragraph(provenance["project"], "Heading2")
    paragraph(
        "SYNTHETIC DEMONSTRATION DATA"
        if provenance["synthetic"]
        else "REAL DATASET · Missing metadata is unavailable",
        "Heading2",
    )
    for key in (
        "dataset",
        "source",
        "source_sha256",
        "run_id",
        "algorithm",
        "weka_version",
        "execution_date",
        "seed",
    ):
        paragraph(f"{key}: {provenance[key]}")
    paragraph("Preprocessing summary", "Heading1")
    for key, value in provenance["quality"].items():
        if key not in ("empty_basket_ids", "missing_by_column"):
            paragraph(f"{key}: {value}")
    paragraph("Data warehouse architecture", "Heading1")
    paragraph(
        "dim_product / dim_customer / dim_store / dim_date → fact_sales. Grain: one transaction line item. Dataset-scoped dimensions and facts enforce isolation. ETL replaces facts atomically. All OLAP dimensions and measures are allowlisted and query values are bound parameters."
    )
    paragraph("Algorithm configuration", "Heading1")
    paragraph(json.dumps(provenance["parameters"], indent=2))
    paragraph(
        "Native support/confidence settings are distinct from post-processing lift, side-size and ranking filters. Metrics below are basket-validated. WEKA conviction is retained separately because it uses a finite-sample correction."
    )
    paragraph("Frequent itemsets", "Heading1")
    for item in sorted(itemsets, key=lambda i: -i["support"])[:30]:
        paragraph(
            f"{' + '.join(item['items'])}: {item['count']} transactions, support {item['support']:.2%}"
        )
    paragraph("Association rules and mathematical analysis", "Heading1")
    for rule in rules[:100]:
        left = " + ".join(product_names.get(p, p) for p in rule["antecedent"])
        right = " + ".join(product_names.get(p, p) for p in rule["consequent"])
        paragraph(f"{left} → {right}", "Heading3")
        paragraph(
            f"Support {rule['support']:.2%}; confidence {rule['confidence']:.2%}; lift {rule['lift']:.3f}; leverage {rule['leverage']:.5f}. Actual co-occurrence: {rule['transaction_count']}. Expected under independence: {rule['antecedent_count'] * rule['consequent_count'] / rule['total_transactions']:.2f}."
        )
    if rules:
        import matplotlib.pyplot as plt

        fig, axes = plt.subplots(1, 3, figsize=(10, 3))
        for axis, key in zip(axes, ("support", "confidence", "lift")):
            values = [r[key] for r in rules]
            low, high = min(values), max(values)
            axis.hist(
                values,
                bins=min(12, len(values)),
                range=(low - 0.5, high + 0.5) if high - low < 1e-8 else None,
                color="#6366f1",
            )
            axis.set_title(key.title())
            axis.set_ylabel("Rules")
        fig.tight_layout()
        chart = BytesIO()
        fig.savefig(chart, format="png", dpi=150)
        plt.close(fig)
        chart.seek(0)
        story.append(Image(chart, width=7 * inch, height=2.1 * inch))
    paragraph("Algorithm comparison", "Heading1")
    if not comparisons:
        paragraph(
            "No completed benchmark exists for this dataset. No performance claims are made."
        )
    for comparison in comparisons:
        paragraph(
            f"Comparison {comparison['id']} · {comparison['results'].get('note', '')}"
        )
        for row in comparison["results"].get("rows", []):
            paragraph(
                f"{row['algorithm']} · {row['size']} baskets · {row['repeats']} repeats · median {row['runtime_ms']:.2f} ms · {row['rules']} rules · {row['itemsets']} itemsets"
            )
    paragraph("Retail recommendations", "Heading1")
    paragraph(
        "Evaluate strongly associated products for joint displays, bundle experiments, cross-selling and coordinated inventory monitoring. Use full antecedents and consequent sets. Positive association is observational; it does not establish causation or guaranteed sales improvement."
    )
    paragraph("Conclusion", "Heading1")
    paragraph(
        f"This report contains {len(rules)} persisted WEKA rules and {len(itemsets)} itemsets for the selected run. Support and confidence are proportions, displayed as percentages. Missing pricing or customer metadata is not imputed. Validate strategies in controlled retail trials."
    )
    if include_raw and run:
        story.append(PageBreak())
        paragraph("Raw WEKA output · academic verification", "Heading1")
        # Paragraph wrapping prevents very long product descriptions overflowing the page.
        for line in run.raw_output.splitlines():
            paragraph(line, "Code")
    SimpleDocTemplate(
        buffer,
        pagesize=(612, 792),
        rightMargin=40,
        leftMargin=40,
        title="BasketIQ Market Basket Analysis",
    ).build(story)
    return buffer.getvalue(), "application/pdf"

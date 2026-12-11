import { useState } from "react";
import {
  FileText,
  FileSpreadsheet,
  FileDown,
  Download,
  ShieldCheck,
  Check,
} from "lucide-react";
import { useWorkspace, useRuns } from "../hooks/useWorkspace";
import {
  PageHeading,
  Panel,
  DataGate,
  Field,
  Badge,
} from "../components/shared";
import { Button } from "../components/ui/button";
import { download } from "../services/api";
const formats = [
  {
    format: "pdf",
    name: "Academic analysis report",
    type: "PDF document",
    description:
      "A complete narrative with preprocessing, architecture, configuration, itemsets, rules, charts, comparison and retail insights.",
    icon: FileText,
  },
  {
    format: "excel",
    name: "Research workbook",
    type: "Excel workbook",
    description:
      "Separate worksheets for rules, provenance, data quality, frequent itemsets and measured algorithm comparisons.",
    icon: FileSpreadsheet,
  },
  {
    format: "csv",
    name: "Association rule dataset",
    type: "CSV spreadsheet",
    description:
      "Analysis-ready validated rules with dataset provenance, run identifiers, parameters and metrics in every row.",
    icon: FileDown,
  },
];
export default function ReportsPage() {
  const { dataset, datasetId } = useWorkspace();
  const runs = useRuns();
  const [runId, setRunId] = useState("");
  const [raw, setRaw] = useState(true);
  return (
    <>
      <PageHeading
        eyebrow="MAKE YOUR RESEARCH REVIEWABLE"
        title="Reports & exports"
        description="Share reproducible findings with complete provenance and genuine WEKA evidence."
      >
        <Badge tone="green">
          <ShieldCheck size={12} />
          Computed results only
        </Badge>
      </PageHeading>
      <DataGate>
        <Panel
          title="Choose the evidence behind your report"
          description="Every report clearly identifies synthetic data, missing information and the selected algorithm run."
        >
          <div className="report-options">
            <Field label="Mining run">
              <select value={runId} onChange={(e) => setRunId(e.target.value)}>
                <option value="">Latest completed run</option>
                {runs.data?.items
                  .filter((r) => r.status === "completed")
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.algorithm} · {r.id.slice(0, 8)} · WEKA {r.weka_version}
                    </option>
                  ))}
              </select>
            </Field>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={raw}
                onChange={(e) => setRaw(e.target.checked)}
              />
              Include original WEKA output in PDF and Excel
            </label>
          </div>
          <div className="notice">
            <ShieldCheck size={18} />
            <p>
              Dataset: <strong>{dataset?.name}</strong> ·{" "}
              {dataset?.synthetic ? "SYNTHETIC DATA" : "Uploaded / real source"}{" "}
              · source SHA-256 and run parameters are included automatically.
            </p>
          </div>
        </Panel>
        <div className="report-grid">
          {formats.map(({ format, name, type, description, icon: Icon }) => (
            <article className="report-card" key={format}>
              <span className={`report-icon ${format}`}>
                <Icon size={29} />
              </span>
              <Badge>{type}</Badge>
              <h2>{name}</h2>
              <p>{description}</p>
              <ul>
                {[
                  "Dataset provenance & synthetic label",
                  "Run ID and WEKA version",
                  "Actual measured association metrics",
                ].map((item) => (
                  <li key={item}>
                    <Check size={14} />
                    {item}
                  </li>
                ))}
              </ul>
              <Button
                className="full-width"
                variant={format === "pdf" ? "default" : "outline"}
                onClick={() =>
                  download(`/reports/export/${format}`, {
                    dataset_id: datasetId,
                    run_id: runId || undefined,
                    include_raw: raw,
                  })
                }
              >
                <Download size={15} />
                Export {format === "excel" ? "Excel" : format.toUpperCase()}
              </Button>
            </article>
          ))}
        </div>
        <Panel title="What makes an academic finding verifiable?">
          <div className="verification-grid">
            {[
              [
                "01",
                "Trace the source",
                "Original dataset identity, SHA-256, synthesis seed and cleaning summary.",
              ],
              [
                "02",
                "Inspect the experiment",
                "WEKA 3.8.6, native algorithm options, selected thresholds and execution date.",
              ],
              [
                "03",
                "Recalculate the metrics",
                "Supports validated on original baskets; full rule sides retained.",
              ],
              [
                "04",
                "Reproduce the outcome",
                "Download presence-only ARFF and raw WEKA output from Market Basket Analysis.",
              ],
            ].map(([n, title, text]) => (
              <div key={n}>
                <span>{n}</span>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </Panel>
      </DataGate>
    </>
  );
}

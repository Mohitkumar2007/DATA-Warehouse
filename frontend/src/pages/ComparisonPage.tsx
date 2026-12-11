import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Play, GitCompareArrows, Info } from "lucide-react";
import { toast } from "sonner";
import { useApi, useWorkspace } from "../hooks/useWorkspace";
import { api, errorMessage } from "../services/api";
import {
  PageHeading,
  Panel,
  DataGate,
  Field,
  Badge,
  Status,
  Progress,
  DataTable,
  Empty,
} from "../components/shared";
import { Button } from "../components/ui/button";
import { MiningForm, defaultParameters } from "../components/MiningForm";
import { Bars, histogram } from "../charts/Charts";
import { number, percent } from "../utils/format";
export default function ComparisonPage() {
  const { datasetId } = useWorkspace();
  const [parameters, setParameters] = useState(defaultParameters);
  const [repeats, setRepeats] = useState(3);
  const [sizes, setSizes] = useState([1000, 2500, 5000, 10000]);
  const [selected, setSelected] = useState("");
  const list = useApi("comparisons", "/comparison", {}, true, true);
  const job =
    list.data?.items.find((j: any) => j.id === selected) || list.data?.items[0];
  const start = useMutation({
    mutationFn: async () =>
      (
        await api.post("/comparison/run", {
          dataset_id: datasetId,
          ...parameters,
          sizes,
          repeats,
        })
      ).data,
    onSuccess: (data) => {
      setSelected(data.id);
      toast.success("Paired benchmark queued.");
      void list.refetch();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const rows = job?.results.rows || [];
  return (
    <>
      <PageHeading
        eyebrow="EVIDENCE OVER ASSUMPTIONS"
        title="Algorithm comparison"
        description="A fair, reproducible comparison of Apriori and FP-Growth on the same baskets."
      >
        <Badge tone="indigo">Repeated runs · median runtime</Badge>
      </PageHeading>
      <DataGate>
        <div className="experiment-layout">
          <Panel
            title="Benchmark configuration"
            description="Both algorithms receive the same seeded subsets, support and confidence thresholds."
          >
            <MiningForm parameters={parameters} onChange={setParameters} />
            <Field label="Transaction subset sizes">
              <div className="size-options">
                {[1000, 2500, 5000, 10000].map((size) => (
                  <label key={size}>
                    <input
                      type="checkbox"
                      checked={sizes.includes(size)}
                      onChange={(e) =>
                        setSizes(
                          e.target.checked
                            ? [...sizes, size]
                            : sizes.filter((s) => s !== size),
                        )
                      }
                    />
                    {number(size)}
                  </label>
                ))}
              </div>
            </Field>
            <Field label="Repeated executions per algorithm">
              <input
                type="number"
                min={1}
                max={5}
                value={repeats}
                onChange={(e) => setRepeats(Number(e.target.value))}
              />
            </Field>
            <Button
              className="full-width"
              disabled={start.isPending || !sizes.length}
              onClick={() => start.mutate()}
            >
              <Play size={15} />
              Run paired benchmark
            </Button>
          </Panel>
          <Panel
            title="Benchmark history"
            description="Actual measurements; no classification accuracy metrics"
          >
            <div className="run-list">
              {list.data?.items.map((j: any) => (
                <button
                  className={`run-card ${job?.id === j.id ? "selected" : ""}`}
                  key={j.id}
                  onClick={() => setSelected(j.id)}
                >
                  <div>
                    <GitCompareArrows size={20} />
                    <strong>{j.id.slice(0, 8)}</strong>
                    <Status status={j.status} />
                  </div>
                  <p>
                    {j.parameters.sizes.join(" / ")} baskets ·{" "}
                    {j.parameters.repeats} repeats
                  </p>
                  <Progress value={j.progress} />
                  {j.error && <p className="text-red">{j.error}</p>}
                </button>
              ))}
              {!job && (
                <Empty
                  title="Measure your first benchmark"
                  description="JVM startup is measured separately from the algorithm execution time."
                />
              )}
            </div>
          </Panel>
        </div>
        {rows.length > 0 && (
          <>
            <div className="notice">
              <Info size={18} />
              <p>{job.results.note}</p>
            </div>
            <div className="chart-grid">
              <Panel
                title="Median algorithm runtime"
                description="Milliseconds, excluding Java startup"
              >
                <Bars
                  data={rows.map((r: any) => ({
                    name: `${r.size} · ${r.algorithm === "apriori" ? "AP" : "FP"}`,
                    value: r.runtime_ms,
                  }))}
                />
              </Panel>
              <Panel title="Generated rule count">
                <Bars
                  data={rows.map((r: any) => ({
                    name: `${r.size} · ${r.algorithm === "apriori" ? "AP" : "FP"}`,
                    value: r.rules,
                  }))}
                  color="#10b981"
                />
              </Panel>
            </div>
            <Panel
              title="Measured benchmark results"
              description="A shared subset fingerprint confirms paired input equivalence"
            >
              <DataTable
                rows={rows}
                columns={[
                  {
                    key: "size",
                    label: "Transactions",
                    render: (r) => number(r.size),
                  },
                  {
                    key: "algorithm",
                    label: "Algorithm",
                    render: (r) => <Badge tone="indigo">{r.algorithm}</Badge>,
                  },
                  {
                    key: "runtime_ms",
                    label: "Median runtime",
                    render: (r) => `${number(r.runtime_ms, 2)} ms`,
                  },
                  {
                    key: "process_runtime_ms",
                    label: "Including JVM",
                    render: (r) => `${number(r.process_runtime_ms, 2)} ms`,
                  },
                  { key: "rules", label: "Rules" },
                  { key: "itemsets", label: "Itemsets" },
                  {
                    key: "average_support",
                    label: "Avg support",
                    render: (r) => percent(r.average_support),
                  },
                  {
                    key: "average_confidence",
                    label: "Avg confidence",
                    render: (r) => percent(r.average_confidence),
                  },
                  {
                    key: "average_lift",
                    label: "Avg lift",
                    render: (r) => number(r.average_lift, 3),
                  },
                  { key: "common_rules", label: "Common" },
                  { key: "unique_rules", label: "Unique" },
                  {
                    key: "memory_mb",
                    label: "Memory",
                    render: () => "Not measured",
                  },
                  {
                    key: "subset_sha256",
                    label: "Subset SHA-256",
                    render: (r) => (
                      <code title={r.subset_sha256}>
                        {r.subset_sha256.slice(0, 12)}
                      </code>
                    ),
                  },
                ]}
              />
            </Panel>
            <div className="chart-grid">
              {rows.slice(-2).flatMap((row: any) =>
                ["support", "confidence", "lift"].map((key) => (
                  <Panel
                    key={`${row.algorithm}-${key}`}
                    title={`${row.algorithm} · ${key} distribution`}
                    description={`${number(row.size)} identical input baskets`}
                  >
                    <Bars
                      data={histogram(row[`${key}_distribution`])}
                      x="range"
                      y="count"
                      color={
                        row.algorithm === "apriori" ? "#6366f1" : "#10b981"
                      }
                    />
                  </Panel>
                )),
              )}
            </div>
            <Panel
              title="Common versus unique rules"
              description="Rule identity includes the full antecedent and consequent"
            >
              <Bars
                data={rows.slice(-2).flatMap((r: any) => [
                  { name: `${r.algorithm} common`, value: r.common_rules },
                  { name: `${r.algorithm} unique`, value: r.unique_rules },
                ])}
              />
            </Panel>
          </>
        )}
      </DataGate>
    </>
  );
}

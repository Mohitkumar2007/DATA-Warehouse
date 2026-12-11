import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  FlaskConical,
  Play,
  Download,
  FileCode2,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import {
  useApi,
  useWorkspace,
  useRuns,
  useProducts,
} from "../hooks/useWorkspace";
import { api, download, errorMessage } from "../services/api";
import {
  PageHeading,
  Panel,
  DataGate,
  Field,
  Status,
  Progress,
  Badge,
  DataTable,
  Empty,
} from "../components/shared";
import { Button } from "../components/ui/button";
import { Dialog } from "../components/ui/dialog";
import { MiningForm, defaultParameters } from "../components/MiningForm";
import { RuleDetails } from "../components/RuleDetails";
import { Bars, RuleScatter, histogram } from "../charts/Charts";
import { number, percent, shortDate } from "../utils/format";
import type { Page, Rule } from "../types";
export default function MiningPage() {
  const { datasetId } = useWorkspace();
  const runs = useRuns();
  const products = useProducts();
  const [algorithm, setAlgorithm] = useState("both");
  const [parameters, setParameters] = useState(defaultParameters);
  const [selected, setSelected] = useState("");
  const [arffOpen, setArffOpen] = useState(false);
  const [ruleId, setRuleId] = useState<string>();
  const run =
    runs.data?.items.find((r) => r.id === selected) || runs.data?.items[0];
  const results = useApi<Page<Rule>>(
    "mining-rules",
    `/mining/runs/${run?.id}/rules`,
    { limit: 5000 },
    run?.status === "completed",
  );
  const itemsets = useApi(
    "itemsets",
    `/mining/runs/${run?.id}/itemsets`,
    { limit: 30 },
    run?.status === "completed",
  );
  const arff = useApi(
    "arff",
    `/mining/runs/${run?.id}/arff`,
    { preview: true },
    arffOpen && !!run,
  );
  const names = Object.fromEntries(
    (products.data?.items || []).map((p) => [p.product_id, p.product_name]),
  );
  const rules = results.data?.items || [];
  const average = (key: "support" | "confidence") =>
    rules.length ? rules.reduce((s, r) => s + r[key], 0) / rules.length : null;
  const start = useMutation({
    mutationFn: async () =>
      (
        await api.post("/mining/run", {
          dataset_id: datasetId,
          algorithm,
          ...parameters,
        })
      ).data,
    onSuccess: (data) => {
      toast.success("Real WEKA experiment queued.");
      setSelected(data.runs[0].id);
      void runs.refetch();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <>
      <PageHeading
        eyebrow="PATTERNS, POWERED BY REAL WEKA"
        title="Market basket analysis"
        description="Design an experiment. Discover the products your customers buy together."
      >
        <Badge tone="green">
          <CheckCircle2 size={12} />
          Java engine · WEKA 3.8.6
        </Badge>
      </PageHeading>
      <DataGate>
        <div className="experiment-layout">
          <Panel
            title="Configure your experiment"
            description="Native support and confidence; explicit post-processing filters"
          >
            <Field label="Mining algorithm">
              <div className="algorithm-selector">
                {[
                  ["apriori", "Apriori", "Candidate generation"],
                  ["fpgrowth", "FP-Growth", "Pattern-growth tree"],
                  ["both", "Compare both", "Same transaction baskets"],
                ].map(([key, label, description]) => (
                  <button
                    className={algorithm === key ? "selected" : ""}
                    key={key}
                    onClick={() => setAlgorithm(key)}
                  >
                    <FlaskConical size={17} />
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </button>
                ))}
              </div>
            </Field>
            <MiningForm parameters={parameters} onChange={setParameters} />
            <Button
              className="full-width"
              disabled={start.isPending}
              onClick={() => start.mutate()}
            >
              <Play size={15} />
              {start.isPending
                ? "Queuing experiment..."
                : "Run WEKA experiment"}
            </Button>
            <p className="small muted center">
              Dedicated worker · bounded Java heap · execution timeout · basket
              validation
            </p>
          </Panel>
          <Panel
            title="Experiment history"
            description="Every run is persisted for academic verification"
          >
            <div className="run-list">
              {runs.data?.items.length ? (
                runs.data.items.map((r) => (
                  <button
                    className={`run-card ${run?.id === r.id ? "selected" : ""}`}
                    key={r.id}
                    onClick={() => setSelected(r.id)}
                  >
                    <div>
                      <span className="run-symbol">
                        <FlaskConical size={18} />
                      </span>
                      <div>
                        <strong>
                          {r.algorithm === "apriori" ? "Apriori" : "FP-Growth"}
                        </strong>
                        <small>
                          {r.id.slice(0, 8)} · {shortDate(r.created_at)}
                        </small>
                      </div>
                      <Status status={r.status} />
                    </div>
                    <div className="run-card-stats">
                      <span>{number(r.statistics.rule_count)} rules</span>
                      <span>
                        {r.runtime_ms == null
                          ? "Awaiting result"
                          : `${number(r.runtime_ms, 1)} ms`}
                      </span>
                    </div>
                    {["queued", "running"].includes(r.status) && (
                      <Progress value={r.progress} />
                    )}
                  </button>
                ))
              ) : (
                <Empty
                  title="Your first experiment awaits"
                  description="Configure thresholds and run the Java WEKA engine."
                />
              )}
            </div>
          </Panel>
        </div>
        {run && (
          <>
            <Panel
              title="Execution details"
              description={`Run ${run.id}`}
              action={<Status status={run.status} />}
            >
              <div className="run-toolbar">
                <Badge tone="indigo">{run.algorithm}</Badge>
                <span>WEKA {run.weka_version || "3.8.6"}</span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={run.status !== "completed"}
                  onClick={() => setArffOpen(true)}
                >
                  <FileCode2 size={14} />
                  ARFF preview
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={run.status !== "completed"}
                  onClick={() => download(`/mining/runs/${run.id}/arff`)}
                >
                  <Download size={14} />
                  Download ARFF
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={run.status !== "completed"}
                  onClick={() => download(`/mining/runs/${run.id}/weka-output`)}
                >
                  <Download size={14} />
                  Raw WEKA output
                </Button>
              </div>
              <pre className="log-output">
                {run.logs}
                {run.error ? `\nERROR: ${run.error}` : ""}
              </pre>
              {run.statistics.excluded_products > 0 && (
                <div className="notice">
                  {run.statistics.excluded_products} lower-frequency products
                  were excluded by the configured product cap.
                </div>
              )}
            </Panel>
            {run.status === "completed" && (
              <>
                <div className="quality-grid">
                  {[
                    ["Association rules", number(rules.length)],
                    ["Frequent itemsets", number(run.statistics.itemset_count)],
                    ["Engine runtime", `${number(run.runtime_ms, 2)} ms`],
                    [
                      "Highest lift",
                      rules.length
                        ? number(Math.max(...rules.map((r) => r.lift)), 3)
                        : "N/A",
                    ],
                    ["Avg confidence", percent(average("confidence"))],
                    ["Avg support", percent(average("support"))],
                    [
                      "Passing filters",
                      number(run.statistics.passing_rule_count),
                    ],
                    [
                      "Baskets analyzed",
                      number(run.statistics.transaction_count),
                    ],
                  ].map(([label, value]) => (
                    <div className="quality-card" key={label}>
                      <span>{label}</span>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>
                <div className="chart-grid">
                  <Panel
                    title="Support vs. confidence"
                    description="Bubble size represents lift"
                  >
                    <RuleScatter rules={rules} />
                  </Panel>
                  <Panel title="Top rules by lift">
                    <Bars
                      data={rules.slice(0, 8).map((r, i) => ({
                        name: `Rule ${i + 1}`,
                        value: r.lift,
                      }))}
                      horizontal
                    />
                  </Panel>
                  {(["support", "confidence", "lift"] as const).map((key) => (
                    <Panel
                      key={key}
                      title={`${key[0].toUpperCase() + key.slice(1)} distribution`}
                    >
                      <Bars
                        data={histogram(rules.map((r) => r[key]))}
                        x="range"
                        y="count"
                      />
                    </Panel>
                  ))}
                  <Panel title="Frequent itemset frequency">
                    <Bars
                      data={(itemsets.data?.items || [])
                        .slice(0, 8)
                        .map((i: any) => ({
                          name: i.items
                            .map((p: string) => names[p] || p)
                            .join(" + "),
                          value: i.count,
                        }))}
                      horizontal
                    />
                  </Panel>
                </div>
                <Panel
                  title="Association rules"
                  description="Select any rule to inspect its interpretation and original metrics"
                >
                  <DataTable
                    rows={rules.slice(0, 20)}
                    onRowClick={(r) => setRuleId(r.id)}
                    columns={[
                      {
                        key: "antecedent",
                        label: "When customers buy",
                        render: (r) => (
                          <strong>
                            {r.antecedent
                              .map((p: string) => names[p] || p)
                              .join(" + ")}
                          </strong>
                        ),
                      },
                      {
                        key: "consequent",
                        label: "They also buy",
                        render: (r) => (
                          <span className="rule-consequent">
                            <ArrowRight size={14} />
                            {r.consequent
                              .map((p: string) => names[p] || p)
                              .join(" + ")}
                          </span>
                        ),
                      },
                      {
                        key: "support",
                        label: "Support",
                        render: (r) => percent(r.support),
                      },
                      {
                        key: "confidence",
                        label: "Confidence",
                        render: (r) => percent(r.confidence),
                      },
                      {
                        key: "lift",
                        label: "Lift",
                        render: (r) => (
                          <Badge tone="green">{r.lift.toFixed(2)}×</Badge>
                        ),
                      },
                    ]}
                  />
                </Panel>
                <Panel
                  title="Frequent itemsets"
                  description="Extracted directly from the WEKA model’s itemsets"
                >
                  <DataTable
                    rows={itemsets.data?.items || []}
                    columns={[
                      {
                        key: "items",
                        label: "Product combination",
                        render: (r) =>
                          r.items.map((p: string) => names[p] || p).join(" + "),
                      },
                      {
                        key: "count",
                        label: "Transactions",
                        render: (r) => number(r.count),
                      },
                      {
                        key: "support",
                        label: "Support",
                        render: (r) => percent(r.support),
                      },
                    ]}
                  />
                </Panel>
              </>
            )}
          </>
        )}
        <Dialog
          open={arffOpen}
          onOpenChange={setArffOpen}
          title="WEKA basket ARFF"
          description="Product IDs map directly to dataset product identifiers. Apriori: t / missing. FP-Growth: sparse f / t, positive index 2."
        >
          <pre>{arff.data?.content || "Loading ARFF..."}</pre>
          <p className="small muted">
            Preview shows the first 150 lines. Download the full ARFF for
            verification.
          </p>
        </Dialog>
        <RuleDetails id={ruleId} onClose={() => setRuleId(undefined)} />
      </DataGate>
    </>
  );
}

import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, Download, ArrowRight } from "lucide-react";
import {
  useApi,
  useProducts,
  useRuns,
  useWorkspace,
} from "../hooks/useWorkspace";
import {
  PageHeading,
  Panel,
  DataGate,
  Field,
  DataTable,
  Pagination,
  Badge,
  ErrorState,
  Skeleton,
} from "../components/shared";
import { RuleDetails } from "../components/RuleDetails";
import { Button } from "../components/ui/button";
import { download } from "../services/api";
import { percent, number } from "../utils/format";
export default function RulesPage() {
  const [params] = useSearchParams();
  const { datasetId } = useWorkspace();
  const products = useProducts();
  const runs = useRuns();
  const [runId, setRunId] = useState("");
  const [search, setSearch] = useState(params.get("search") || "");
  const [support, setSupport] = useState(0);
  const [confidence, setConfidence] = useState(0);
  const [lift, setLift] = useState(1);
  const [antecedent, setAntecedent] = useState("");
  const [consequent, setConsequent] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("lift");
  const [direction, setDirection] = useState("desc");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string>();
  const names = Object.fromEntries(
    (products.data?.items || []).map((p) => [p.product_id, p.product_name]),
  );
  const query = useApi("rules", "/rules", {
    run_id: runId || undefined,
    search,
    min_support: support / 100,
    min_confidence: confidence / 100,
    min_lift: lift,
    antecedent_product: antecedent || undefined,
    consequent_product: consequent || undefined,
    category: category || undefined,
    sort,
    direction,
    offset,
    limit: 20,
  });
  const onSort = (key: string) => {
    if (
      ![
        "support",
        "confidence",
        "lift",
        "leverage",
        "conviction",
        "transaction_count",
        "id",
      ].includes(key)
    )
      return;
    setDirection(sort === key && direction === "desc" ? "asc" : "desc");
    setSort(key);
    setOffset(0);
  };
  return (
    <>
      <PageHeading
        eyebrow="FROM CORRELATION TO UNDERSTANDING"
        title="Association rule explorer"
        description="Search, filter, and understand the relationships hidden in your transactions."
      >
        <Button
          variant="outline"
          onClick={() =>
            download("/reports/export/csv", {
              dataset_id: datasetId,
              run_id: runId || undefined,
            })
          }
        >
          <Download size={15} />
          Export rules
        </Button>
      </PageHeading>
      <DataGate>
        <Panel
          title="Find the meaningful patterns"
          description="Support and confidence filters are percentages; lift compares observed co-occurrence to independence."
        >
          <div className="rules-search">
            <Search size={17} />
            <input
              aria-label="Search rules"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setOffset(0);
              }}
              placeholder="Search a product or combination..."
            />
            <select
              aria-label="Mining run"
              value={runId}
              onChange={(e) => {
                setRunId(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">Latest completed run</option>
              {runs.data?.items
                .filter((r) => r.status === "completed")
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.algorithm} · {r.id.slice(0, 8)}
                  </option>
                ))}
            </select>
          </div>
          <div className="rule-filters">
            <Field
              label="Support ≥ (%)"
              hint="Fraction of all baskets containing both sides"
            >
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={support}
                onChange={(e) => {
                  setSupport(Number(e.target.value));
                  setOffset(0);
                }}
              />
            </Field>
            <Field
              label="Confidence ≥ (%)"
              hint="Fraction of antecedent baskets also containing the consequent"
            >
              <input
                type="number"
                min={0}
                max={100}
                value={confidence}
                onChange={(e) => {
                  setConfidence(Number(e.target.value));
                  setOffset(0);
                }}
              />
            </Field>
            <Field label="Lift ≥" hint="1 means expected under independence">
              <input
                type="number"
                min={0}
                step={0.1}
                value={lift}
                onChange={(e) => {
                  setLift(Number(e.target.value));
                  setOffset(0);
                }}
              />
            </Field>
            <Field label="Antecedent product">
              <select
                value={antecedent}
                onChange={(e) => {
                  setAntecedent(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">Any product</option>
                {products.data?.items.map((p) => (
                  <option key={p.product_id} value={p.product_id}>
                    {p.product_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Consequent product">
              <select
                value={consequent}
                onChange={(e) => {
                  setConsequent(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">Any product</option>
                {products.data?.items.map((p) => (
                  <option key={p.product_id} value={p.product_id}>
                    {p.product_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Category">
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">All categories</option>
                {[
                  ...new Set(
                    products.data?.items.map((p) => p.category).filter(Boolean),
                  ),
                ].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
          </div>
        </Panel>
        <Panel
          title="Validated association rules"
          description="Click a row to see its mathematical explanation and retail implications."
          action={
            <Badge tone="indigo">
              {number(query.data?.total)} matching rules
            </Badge>
          }
        >
          {query.isLoading ? (
            <Skeleton />
          ) : query.error ? (
            <ErrorState error={query.error} />
          ) : (
            <>
              <DataTable
                rows={query.data?.items || []}
                sort={sort}
                onSort={onSort}
                onRowClick={(r) => setSelected(r.id)}
                columns={[
                  {
                    key: "id",
                    label: "Rule ID",
                    render: (r) => (
                      <span className="mono muted">{r.id.slice(0, 7)}</span>
                    ),
                  },
                  {
                    key: "antecedent",
                    label: "Antecedent",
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
                    label: "Consequent",
                    render: (r) => (
                      <span className="rule-consequent">
                        <ArrowRight size={13} />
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
                  {
                    key: "leverage",
                    label: "Leverage",
                    render: (r) => r.leverage.toFixed(4),
                  },
                  {
                    key: "conviction",
                    label: "Conviction",
                    render: (r) =>
                      r.conviction_infinite ? "∞" : number(r.conviction, 3),
                  },
                  {
                    key: "transaction_count",
                    label: "Baskets",
                    render: (r) => number(r.transaction_count),
                  },
                  {
                    key: "algorithm",
                    label: "Algorithm",
                    render: (r) => <Badge>{r.algorithm}</Badge>,
                  },
                ]}
              />
              <Pagination
                offset={offset}
                limit={20}
                total={query.data?.total || 0}
                onChange={setOffset}
              />
            </>
          )}
        </Panel>
        <RuleDetails id={selected} onClose={() => setSelected(undefined)} />
      </DataGate>
    </>
  );
}

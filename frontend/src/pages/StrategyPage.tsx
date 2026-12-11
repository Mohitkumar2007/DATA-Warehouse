import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Package,
  ShoppingCart,
  MapPin,
  Megaphone,
  Boxes,
  Calculator,
  ArrowRight,
  Lightbulb,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { useApi, useProducts } from "../hooks/useWorkspace";
import { api, errorMessage } from "../services/api";
import {
  PageHeading,
  Panel,
  DataGate,
  Field,
  Badge,
  Empty,
} from "../components/shared";
import { Button } from "../components/ui/button";
import { RuleDetails } from "../components/RuleDetails";
import { number, percent } from "../utils/format";
const strategies = [
  ["bundles", "Product bundling", Package],
  ["cross-selling", "Cross-selling", ShoppingCart],
  ["layout", "Store layout", MapPin],
  ["promotions", "Promotion planning", Megaphone],
  ["inventory", "Inventory planning", Boxes],
] as const;
export default function StrategyPage() {
  const [kind, setKind] = useState("bundles");
  const [selected, setSelected] = useState<string>();
  const products = useProducts();
  const names = Object.fromEntries(
    (products.data?.items || []).map((p) => [p.product_id, p.product_name]),
  );
  const query = useApi("strategy", `/strategy/${kind}`);
  const [assumptions, setAssumptions] = useState({
    price: 100,
    gross_margin: 30,
    acceptance_rate: 10,
    eligible_transactions: 1000,
    discount: 5,
  });
  const simulate = useMutation({
    mutationFn: async () =>
      (
        await api.post("/strategy/revenue-simulation", {
          ...assumptions,
          gross_margin: assumptions.gross_margin / 100,
          acceptance_rate: assumptions.acceptance_rate / 100,
          discount: assumptions.discount / 100,
        })
      ).data,
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <>
      <PageHeading
        eyebrow="TURN INSIGHT INTO YOUR NEXT EXPERIMENT"
        title="Retail strategy"
        description="Practical, explainable hypotheses grounded in observed purchasing patterns."
      >
        <Badge tone="amber">Association ≠ causation</Badge>
      </PageHeading>
      <DataGate>
        <div className="strategy-tabs">
          {strategies.map(([key, label, Icon]) => (
            <button
              key={key}
              className={kind === key ? "active" : ""}
              onClick={() => setKind(key)}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </div>
        <div className="strategy-grid">
          {query.data?.items.length ? (
            query.data.items.map((r: any, i: number) => (
              <article className="strategy-card" key={r.id}>
                <div className="strategy-card-header">
                  <span className="strategy-number">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <Badge tone="green">{r.lift.toFixed(2)}× lift</Badge>
                </div>
                <h3>
                  {r.antecedent.map((p: string) => names[p] || p).join(" + ")}
                  <ArrowRight size={17} />
                  {r.consequent.map((p: string) => names[p] || p).join(" + ")}
                </h3>
                <p>{r.suggestion}</p>
                <div className="recommendation-metrics">
                  <span>
                    Confidence <strong>{percent(r.confidence)}</strong>
                  </span>
                  <span>
                    Eligible baskets{" "}
                    <strong>{number(r.antecedent_count)}</strong>
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelected(r.id)}
                >
                  Inspect supporting evidence
                  <ArrowRight size={13} />
                </Button>
              </article>
            ))
          ) : (
            <Empty
              title="Let your data guide the strategy"
              description="Run a WEKA experiment to identify positive product associations."
            />
          )}
        </div>
        <div className="notice">
          <Info size={18} />
          <p>{query.data?.note}</p>
        </div>
        <Panel
          title="Revenue opportunity simulator"
          description="Explore assumptions before designing a controlled retail trial"
          action={
            <Badge tone="amber">
              <Calculator size={12} />
              Simulation, not a forecast
            </Badge>
          }
        >
          <div className="simulator-layout">
            <div>
              <div className="form-grid">
                {[
                  ["Product price", "price", 1, 10000000],
                  ["Gross margin (%)", "gross_margin", 0, 100],
                  ["Acceptance rate (%)", "acceptance_rate", 0, 100],
                  [
                    "Eligible transactions",
                    "eligible_transactions",
                    0,
                    100000000,
                  ],
                  ["Proposed discount (%)", "discount", 0, 100],
                ].map(([label, key, min, max]) => (
                  <Field key={key as string} label={label as string}>
                    <input
                      type="number"
                      min={min as number}
                      max={max as number}
                      value={assumptions[key as keyof typeof assumptions]}
                      onChange={(e) => {
                        setAssumptions({
                          ...assumptions,
                          [key]: Number(e.target.value),
                        });
                        simulate.reset();
                      }}
                    />
                  </Field>
                ))}
              </div>
              <Button
                onClick={() => simulate.mutate()}
                disabled={simulate.isPending}
              >
                <Calculator size={15} />
                Calculate opportunity
              </Button>
            </div>
            <div className="simulation-result">
              {simulate.data ? (
                <>
                  <Badge tone="amber">ASSUMPTION-BASED SIMULATION</Badge>
                  <div>
                    <span>Potential incremental revenue</span>
                    <strong>
                      {number(simulate.data.incremental_revenue, 2)}
                    </strong>
                  </div>
                  <div>
                    <span>Potential incremental gross profit</span>
                    <strong
                      className={
                        simulate.data.incremental_gross_profit < 0
                          ? "text-red"
                          : "text-green"
                      }
                    >
                      {number(simulate.data.incremental_gross_profit, 2)}
                    </strong>
                  </div>
                  <p>
                    {number(simulate.data.accepted_recommendations)} assumed
                    accepted recommendations
                  </p>
                  <small>{simulate.data.limitations}</small>
                </>
              ) : (
                <>
                  <Lightbulb size={36} />
                  <h3>What could an experiment unlock?</h3>
                  <p>
                    Enter your assumptions to estimate incremental revenue and
                    gross profit in your chosen currency.
                  </p>
                </>
              )}
            </div>
          </div>
        </Panel>
        <RuleDetails id={selected} onClose={() => setSelected(undefined)} />
      </DataGate>
    </>
  );
}

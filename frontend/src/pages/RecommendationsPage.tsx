import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  ShoppingCart,
  Plus,
  X,
  Sparkles,
  ArrowRight,
  Search,
  Package,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { useProducts, useWorkspace, useRuns } from "../hooks/useWorkspace";
import { api, errorMessage } from "../services/api";
import {
  PageHeading,
  Panel,
  DataGate,
  Badge,
  Empty,
  Field,
} from "../components/shared";
import { Button } from "../components/ui/button";
import { RuleDetails } from "../components/RuleDetails";
import { percent, number } from "../utils/format";
export default function RecommendationsPage() {
  const { datasetId } = useWorkspace();
  const products = useProducts();
  const runs = useRuns();
  const [runId, setRunId] = useState("");
  const [cart, setCart] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string>();
  const names = Object.fromEntries(
    (products.data?.items || []).map((p) => [p.product_id, p.product_name]),
  );
  const recommend = useMutation({
    mutationFn: async () =>
      (
        await api.post("/recommendations", {
          dataset_id: datasetId,
          products: cart,
          run_id: runId || null,
        })
      ).data,
    onError: (e) => toast.error(errorMessage(e)),
  });
  useEffect(() => {
    setCart([]);
    setRunId("");
    recommend.reset();
  }, [datasetId]);
  const change = (items: string[]) => {
    setCart(items);
    recommend.reset();
  };
  return (
    <>
      <PageHeading
        eyebrow="MAKE EVERY BASKET A LITTLE SMARTER"
        title="Product recommendations"
        description="Build a virtual basket and discover relevant products from actual mined rules."
      >
        <Badge tone="green">
          <Sparkles size={12} />
          Explainable recommendations
        </Badge>
      </PageHeading>
      <DataGate>
        <div className="cart-layout">
          <div>
            <Panel
              title="Build your shopping basket"
              description="Select products your customer is already buying"
            >
              <div className="search-box">
                <Search size={16} />
                <input
                  aria-label="Search products"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search your product catalog..."
                />
              </div>
              <div className="catalog-list">
                {products.data?.items
                  .filter((p) =>
                    p.product_name.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((p) => (
                    <button
                      key={p.product_id}
                      disabled={cart.includes(p.product_id)}
                      onClick={() => change([...cart, p.product_id])}
                    >
                      <span className="product-icon">
                        <Package size={17} />
                      </span>
                      <span>
                        <strong>{p.product_name}</strong>
                        <small>{p.category || "Category unavailable"}</small>
                      </span>
                      <Plus size={17} />
                    </button>
                  ))}
              </div>
            </Panel>
          </div>
          <div>
            <Panel
              title="Your basket"
              description="Only complete rule antecedents can trigger a recommendation"
              action={<Badge>{cart.length} products</Badge>}
            >
              {cart.length ? (
                <div className="cart-chips">
                  {cart.map((pid) => (
                    <span key={pid}>
                      <ShoppingCart size={14} />
                      {names[pid] || pid}
                      <button
                        aria-label={`Remove ${names[pid]}`}
                        onClick={() => change(cart.filter((p) => p !== pid))}
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <div className="cart-empty">
                  <ShoppingCart size={30} />
                  <p>Add products to explore associated purchases.</p>
                </div>
              )}
              <Field label="Mining run">
                <select
                  value={runId}
                  onChange={(e) => {
                    setRunId(e.target.value);
                    recommend.reset();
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
              </Field>
              <Button
                className="full-width"
                disabled={recommend.isPending}
                onClick={() => recommend.mutate()}
              >
                <Sparkles size={16} />
                {recommend.isPending
                  ? "Finding relevant products..."
                  : "Get recommendations"}
                <ArrowRight size={15} />
              </Button>
            </Panel>
            {recommend.data && (
              <Panel
                title="A thoughtful next addition"
                description={recommend.data.ranking_formula}
              >
                {recommend.data.recommendations.length ? (
                  recommend.data.recommendations.map((r: any) => (
                    <div className="recommendation-card" key={r.product_id}>
                      <div className="recommendation-header">
                        <span className="rank-circle">{r.rank}</span>
                        <div>
                          <strong>{r.product_name}</strong>
                          <Badge
                            tone={r.type === "association" ? "indigo" : "amber"}
                          >
                            {r.type === "association"
                              ? "WEKA association"
                              : "Popularity fallback"}
                          </Badge>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Add ${r.product_name} to cart`}
                          onClick={() => change([...cart, r.product_id])}
                        >
                          <Plus size={18} />
                        </Button>
                      </div>
                      {r.type === "association" ? (
                        <>
                          <button
                            className="rule-text"
                            onClick={() => setSelected(r.rule_id)}
                          >
                            {r.antecedent
                              .map((p: string) => names[p] || p)
                              .join(" + ")}{" "}
                            →{" "}
                            {r.consequent
                              .map((p: string) => names[p] || p)
                              .join(" + ")}
                          </button>
                          <div className="recommendation-metrics">
                            <span>
                              Confidence{" "}
                              <strong>{percent(r.confidence)}</strong>
                            </span>
                            <span>
                              Lift <strong>{number(r.lift, 2)}×</strong>
                            </span>
                            <span>
                              Support <strong>{percent(r.support)}</strong>
                            </span>
                          </div>
                        </>
                      ) : (
                        <p className="small">
                          Purchased in {number(r.frequency)} observed baskets.
                        </p>
                      )}
                      <p className="small muted">{r.explanation}</p>
                    </div>
                  ))
                ) : (
                  <Empty
                    title="No additional products"
                    description="Your basket already contains all available products."
                  />
                )}
              </Panel>
            )}
            <div className="notice">
              <Info size={18} />
              <p>
                Recommendations are deduplicated and exclude products already in
                your basket. When no full antecedent matches, the engine clearly
                labels observed popularity suggestions.
              </p>
            </div>
          </div>
        </div>
        <RuleDetails id={selected} onClose={() => setSelected(undefined)} />
      </DataGate>
    </>
  );
}

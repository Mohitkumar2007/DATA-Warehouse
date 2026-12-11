import { useApi, useProducts } from "../hooks/useWorkspace";
import { Dialog } from "./ui/dialog";
import { Badge, ErrorState, Skeleton } from "./shared";
import { number, percent } from "../utils/format";
export function RuleDetails({
  id,
  onClose,
}: {
  id?: string;
  onClose: () => void;
}) {
  const query = useApi("rule-details", `/rules/${id}`, {}, !!id);
  const products = useProducts();
  const names = Object.fromEntries(
    (products.data?.items || []).map((p) => [p.product_id, p.product_name]),
  );
  const r = query.data;
  return (
    <Dialog
      open={!!id}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
      title="The story behind the rule"
      description="Basket-validated WEKA association"
      drawer
    >
      {query.isLoading ? (
        <Skeleton />
      ) : query.error ? (
        <ErrorState error={query.error} />
      ) : (
        r && (
          <>
            <Badge tone="indigo">
              {r.algorithm} · {r.id.slice(0, 8)}
            </Badge>
            <div className="rule-equation">
              <div>
                {r.antecedent.map((p: string) => (
                  <Badge key={p}>{names[p] || p}</Badge>
                ))}
              </div>
              <span>↓</span>
              <div>
                {r.consequent.map((p: string) => (
                  <Badge key={p} tone="green">
                    {names[p] || p}
                  </Badge>
                ))}
              </div>
            </div>
            <h3>What this means</h3>
            <p className="readable">{r.interpretation}</p>
            <div className="detail-metrics">
              {[
                ["Support", percent(r.support)],
                ["Confidence", percent(r.confidence)],
                ["Lift", number(r.lift, 3)],
                ["Leverage", number(r.leverage, 5)],
                [
                  "Conviction",
                  r.conviction_infinite ? "∞" : number(r.conviction, 3),
                ],
                ["Matching baskets", number(r.transaction_count)],
              ].map(([key, value]) => (
                <div key={key}>
                  <span>{key}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            <h3>Observed vs. expected</h3>
            <dl className="metadata-list">
              <dt>Antecedent baskets</dt>
              <dd>{number(r.antecedent_count)}</dd>
              <dt>Consequent baskets</dt>
              <dd>{number(r.consequent_count)}</dd>
              <dt>Total baskets</dt>
              <dd>{number(r.total_transactions)}</dd>
              <dt>Expected together</dt>
              <dd>{number(r.expected_cooccurrence, 2)}</dd>
              <dt>Actually together</dt>
              <dd>{number(r.actual_cooccurrence)}</dd>
            </dl>
            <h3>Mathematical explanation</h3>
            <div className="formula-list">
              {Object.entries(r.formulas).map(([key, value]) => (
                <div key={key}>
                  <strong>{key}</strong>
                  <code>{String(value)}</code>
                </div>
              ))}
            </div>
            <p className="small muted">{r.conviction_note}</p>
            <details>
              <summary>Original WEKA metrics</summary>
              <pre>{JSON.stringify(r.weka_metrics, null, 2)}</pre>
            </details>
            <h3>Retail implication</h3>
            <div className="notice">
              <p>{r.business_implication}</p>
            </div>
          </>
        )
      )}
    </Dialog>
  );
}

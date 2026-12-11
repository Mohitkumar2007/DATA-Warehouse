import { Field } from "./shared";
export const defaultParameters = {
  min_support: 0.05,
  min_confidence: 0.7,
  min_lift: 1,
  max_rules: 100,
  max_antecedent: 3,
  max_consequent: 2,
  delta: 0.05,
  ranking_metric: "lift",
  max_products: 100,
};
export type Parameters = typeof defaultParameters;
export function MiningForm({
  parameters,
  onChange,
}: {
  parameters: Parameters;
  onChange: (p: Parameters) => void;
}) {
  const set = (key: string, value: number | string) =>
    onChange({ ...parameters, [key]: value });
  return (
    <div className="mining-form">
      <div className="form-grid">
        {[
          [
            "Minimum support",
            "min_support",
            0.001,
            1,
            0.01,
            "Native WEKA threshold. Fraction of all baskets containing the complete rule.",
          ],
          [
            "Minimum confidence",
            "min_confidence",
            0,
            1,
            0.01,
            "Native WEKA threshold for conditional probability.",
          ],
          [
            "Minimum lift",
            "min_lift",
            0,
            10000,
            0.1,
            "Post-processing filter; not a native confidence setting.",
          ],
          [
            "Maximum final rules",
            "max_rules",
            1,
            5000,
            1,
            "Post-processing output cap. Native Apriori candidate limit is up to 20× this value.",
          ],
        ].map(([label, key, min, max, step, hint]) => (
          <Field
            key={key as string}
            label={label as string}
            hint={hint as string}
          >
            <input
              type="number"
              min={min as number}
              max={max as number}
              step={step as number}
              value={parameters[key as keyof Parameters]}
              onChange={(e) => set(key as string, Number(e.target.value))}
            />
          </Field>
        ))}
      </div>
      <details className="advanced-settings">
        <summary>Advanced experiment settings</summary>
        <div className="form-grid">
          {[
            ["Max antecedent products", "max_antecedent", 1, 5, 1],
            ["Max consequent products", "max_consequent", 1, 5, 1],
            ["Support reduction delta", "delta", 0.001, 1, 0.01],
            ["Maximum products", "max_products", 2, 500, 1],
          ].map(([label, key, min, max, step]) => (
            <Field label={label as string} key={key as string}>
              <input
                type="number"
                min={min as number}
                max={max as number}
                step={step as number}
                value={parameters[key as keyof Parameters]}
                onChange={(e) => set(key as string, Number(e.target.value))}
              />
            </Field>
          ))}
          <Field label="Post-processing ranking">
            <select
              value={parameters.ranking_metric}
              onChange={(e) => set("ranking_metric", e.target.value)}
            >
              {["lift", "confidence", "support", "leverage"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </Field>
        </div>
        <p className="small muted">
          Side-length and lift constraints are post-processing filters.
          FP-Growth also receives a native maximum itemset length equal to the
          sum of both side limits. Products are selected by transaction
          frequency; excluded products are reported. Apriori reduces support
          until its candidate cap or lower threshold is reached.
        </p>
      </details>
    </div>
  );
}

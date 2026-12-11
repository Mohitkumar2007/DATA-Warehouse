import { useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  MarkerType,
  type ReactFlowInstance,
} from "@xyflow/react";
import { toPng, toSvg } from "html-to-image";
import { ResponsiveContainer, Sankey, Tooltip } from "recharts";
import { Search, Download, Network } from "lucide-react";
import { toast } from "sonner";
import { useApi, useProducts } from "../hooks/useWorkspace";
import {
  PageHeading,
  Panel,
  DataGate,
  Field,
  Empty,
  ErrorState,
} from "../components/shared";
import { Button } from "../components/ui/button";
import { RuleDetails } from "../components/RuleDetails";
import { palette } from "../charts/Charts";
import type { Rule } from "../types";
export default function NetworkPage() {
  const products = useProducts();
  const [lift, setLift] = useState(1);
  const [confidence, setConfidence] = useState(70);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string>();
  const [instance, setInstance] = useState<ReactFlowInstance>();
  const canvas = useRef<HTMLDivElement>(null);
  const graph = useApi("network", "/rules/network", {
    min_lift: lift,
    min_confidence: confidence / 100,
  });
  const heatmap = useApi("cooccurrence", "/analytics/cooccurrence");
  const byId = Object.fromEntries(
    (products.data?.items || []).map((p) => [p.product_id, p]),
  );
  const categories = [
    ...new Set(products.data?.items.map((p) => p.category || "Unavailable")),
  ];
  const productColor = (id: string) =>
    palette[
      Math.max(0, categories.indexOf(byId[id]?.category || "Unavailable")) %
        palette.length
    ];
  const { nodes, edges } = useMemo(() => {
    const list = graph.data?.nodes || [];
    const maximum = Math.max(
      1,
      ...(products.data?.items || []).map((p) => p.frequency),
    );
    return {
      nodes: list.map((node: any, index: number) => {
        const angle = (index / list.length) * 2 * Math.PI;
        const product = byId[node.id];
        const size =
          node.kind === "rule"
            ? 50
            : 50 + 45 * Math.sqrt((product?.frequency || 0) / maximum);
        return {
          id: node.id,
          position: {
            x: 400 + Math.cos(angle) * (node.kind === "rule" ? 150 : 320),
            y: 290 + Math.sin(angle) * (node.kind === "rule" ? 150 : 225),
          },
          style: {
            background: "transparent",
            border: "none",
            width: node.kind === "rule" ? 90 : 135,
            opacity:
              search &&
              product &&
              !product.product_name.toLowerCase().includes(search.toLowerCase())
                ? 0.2
                : 1,
          },
          data: {
            label:
              node.kind === "rule" ? (
                <div
                  className="network-rule"
                  title="Conjunction: all antecedent products are required"
                  onClick={() => setSelected(node.rule.id)}
                >
                  <span>AND →</span>
                  <small>{node.rule.confidence.toFixed(2)}</small>
                </div>
              ) : (
                <div
                  className="network-product"
                  title={`${product?.product_name || node.id} · ${product?.category || "Category unavailable"} · ${product?.frequency || 0} baskets`}
                >
                  <div
                    style={{
                      width: size,
                      height: size,
                      background: productColor(node.id) + "20",
                      borderColor: productColor(node.id),
                    }}
                  >
                    <span style={{ color: productColor(node.id) }}>
                      {(product?.product_name || node.id)
                        .slice(0, 2)
                        .toUpperCase()}
                    </span>
                  </div>
                  <strong>{product?.product_name || node.id}</strong>
                  <small>{product?.frequency} baskets</small>
                </div>
              ),
          },
        };
      }),
      edges: (graph.data?.edges || []).map((e: any) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        data: { rule: e.rule },
        style: {
          stroke: "#818cf8",
          strokeWidth: Math.min(6, 1 + e.rule.lift / 2),
          opacity: 0.55,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color: "#818cf8" },
        label:
          e.rule.antecedent.length === 1 && e.rule.consequent.length === 1
            ? `${e.rule.lift.toFixed(1)}×`
            : undefined,
        labelStyle: { fontSize: 10, fill: "#6366f1" },
        labelBgStyle: { fill: "var(--surface)" },
      })),
    };
  }, [graph.data, products.data, search]);
  const exportGraph = async (format: "png" | "svg") => {
    if (!canvas.current) return;
    try {
      const uri = await (format === "png" ? toPng : toSvg)(canvas.current, {
        backgroundColor: document.documentElement.classList.contains("dark")
          ? "#161c2c"
          : "#ffffff",
        filter: (node) =>
          !(
            node instanceof HTMLElement &&
            node.classList?.contains("react-flow__controls")
          ),
      });
      const a = document.createElement("a");
      a.download = `basketiq-product-network.${format}`;
      a.href = uri;
      a.click();
      toast.success("Network exported");
    } catch (e) {
      toast.error(
        "Graph export failed. Try again after the graph finishes rendering.",
      );
    }
  };
  const single = (graph.data?.rules || []).filter(
    (r: Rule) => r.antecedent.length === 1 && r.consequent.length === 1,
  ) as Rule[];
  const sankeyNodes = [
    ...new Set(
      single.flatMap((r) => [`A:${r.antecedent[0]}`, `B:${r.consequent[0]}`]),
    ),
  ];
  const sankey = {
    nodes: sankeyNodes.map((p) => ({
      name: byId[p.slice(2)]?.product_name || p.slice(2),
    })),
    links: single.map((r) => ({
      source: sankeyNodes.indexOf(`A:${r.antecedent[0]}`),
      target: sankeyNodes.indexOf(`B:${r.consequent[0]}`),
      value: r.transaction_count,
    })),
  };
  const maxCo = Math.max(1, ...(heatmap.data?.matrix || []).flat());
  return (
    <>
      <PageHeading
        eyebrow="SEE THE CONNECTIONS"
        title="Product association network"
        description="Explore how products connect, and the strength of the relationships between them."
      >
        <Button variant="outline" onClick={() => exportGraph("svg")}>
          <Download size={15} />
          SVG
        </Button>
        <Button variant="outline" onClick={() => exportGraph("png")}>
          <Download size={15} />
          Export PNG
        </Button>
      </PageHeading>
      <DataGate>
        <Panel
          title="Your retail ecosystem"
          description="Node size = purchase frequency · Edge thickness = lift · Arrows = recommendation direction"
        >
          <div className="network-controls">
            <div className="search-box">
              <Search size={16} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search network products"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && search)
                    void instance?.fitView({
                      nodes: nodes.filter((n: any) =>
                        byId[n.id]?.product_name
                          .toLowerCase()
                          .includes(search.toLowerCase()),
                      ),
                      padding: 1,
                      duration: 350,
                    });
                }}
                placeholder="Find a product..."
              />
            </div>
            <Field label={`Minimum confidence: ${confidence}%`}>
              <input
                type="range"
                min={0}
                max={100}
                value={confidence}
                onChange={(e) => setConfidence(Number(e.target.value))}
              />
            </Field>
            <Field label={`Minimum lift: ${lift.toFixed(1)}×`}>
              <input
                type="range"
                min={0}
                max={8}
                step={0.1}
                value={lift}
                onChange={(e) => setLift(Number(e.target.value))}
              />
            </Field>
          </div>
          {graph.error ? (
            <ErrorState error={graph.error} />
          ) : nodes.length ? (
            <div className="network-canvas" ref={canvas}>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                fitView
                onInit={setInstance}
                onEdgeClick={(_, edge) =>
                  setSelected((edge.data?.rule as Rule)?.id)
                }
                nodesConnectable={false}
              >
                <Background color="#cbd5e1" gap={24} />
                <Controls />
                <MiniMap nodeColor="#818cf8" zoomable pannable />
              </ReactFlow>
            </div>
          ) : (
            <Empty
              title="No relationships at these thresholds"
              description="Run a WEKA experiment or lower the lift and confidence filters."
            />
          )}
          <div className="network-legend">
            {categories.map((c, i) => (
              <span key={c}>
                <i style={{ background: palette[i % palette.length] }} />
                {c}
              </span>
            ))}
          </div>
          <div className="notice">
            <Network size={18} />
            <p>
              {graph.data?.semantics ||
                "Multi-product rules use a grouped AND rule node. Every incoming product is required; outgoing edges represent the full consequent set."}
            </p>
          </div>
        </Panel>
        <div className="chart-grid">
          <Panel
            title="Product co-occurrence heatmap"
            description="Actual transaction counts for the 12 most frequently purchased products"
          >
            <div className="heatmap-scroll">
              {heatmap.data && (
                <table className="heatmap">
                  <thead>
                    <tr>
                      <th />
                      {heatmap.data.products.map((p: string) => (
                        <th key={p} title={byId[p]?.product_name || p}>
                          {(byId[p]?.product_name || p).slice(0, 7)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {heatmap.data.products.map((p: string, i: number) => (
                      <tr key={p}>
                        <th>{(byId[p]?.product_name || p).slice(0, 12)}</th>
                        {heatmap.data.matrix[i].map(
                          (count: number, j: number) => (
                            <td
                              key={j}
                              title={`${byId[p]?.product_name} + ${byId[heatmap.data.products[j]]?.product_name}: ${count} baskets`}
                              style={{
                                background: `rgba(99,102,241,${0.05 + (0.8 * count) / maxCo})`,
                              }}
                            >
                              {count}
                            </td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Panel>
          <Panel
            title="Directed product flow"
            description="Single-product rules only · flow width = matching transaction count"
          >
            {single.length ? (
              <div className="chart sankey">
                <ResponsiveContainer>
                  <Sankey
                    data={sankey}
                    nodePadding={20}
                    nodeWidth={12}
                    margin={{ left: 100, right: 100, top: 12, bottom: 12 }}
                    link={{ stroke: "#a5b4fc" }}
                  >
                    <Tooltip />
                  </Sankey>
                </ResponsiveContainer>
              </div>
            ) : (
              <Empty
                title="No single-product rules"
                description="Multi-product rules remain visible in the network above."
              />
            )}
            <p className="small muted">
              Flows may overlap in their underlying transactions; they are not
              additive sales volume.
            </p>
          </Panel>
        </div>
        <RuleDetails id={selected} onClose={() => setSelected(undefined)} />
      </DataGate>
    </>
  );
}

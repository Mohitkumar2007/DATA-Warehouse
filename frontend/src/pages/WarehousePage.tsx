import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ReactFlow, Background, Controls, MarkerType } from "@xyflow/react";
import { Database, Play } from "lucide-react";
import { toast } from "sonner";
import { useApi, useWorkspace } from "../hooks/useWorkspace";
import { api, errorMessage } from "../services/api";
import {
  PageHeading,
  Panel,
  DataGate,
  DataTable,
  Field,
  Badge,
  Pagination,
} from "../components/shared";
import { Button } from "../components/ui/button";
import { number } from "../utils/format";
const dims = [
  "year",
  "quarter",
  "month",
  "day",
  "category",
  "subcategory",
  "product",
  "region",
  "city",
  "store",
  "customer",
  "segment",
];
export default function WarehousePage() {
  const { datasetId } = useWorkspace();
  const stats = useApi("warehouse", "/warehouse/statistics");
  const schema = useApi("schema", "/warehouse/schema");
  const [table, setTable] = useState("fact_sales");
  const [offset, setOffset] = useState(0);
  const rows = useApi("warehouse-table", `/warehouse/tables/${table}`, {
    offset,
    limit: 15,
  });
  const [operation, setOperation] = useState("roll-up");
  const [dimension, setDimension] = useState("category");
  const [second, setSecond] = useState("");
  const [measure, setMeasure] = useState("sales_amount");
  const [aggregation, setAggregation] = useState("sum");
  const [filterDimension, setFilterDimension] = useState("");
  const [filterValues, setFilterValues] = useState("");
  const [secondFilter, setSecondFilter] = useState("");
  const [secondValues, setSecondValues] = useState("");
  const query = useMutation({
    mutationFn: async () =>
      (
        await api.post("/warehouse/olap", {
          dataset_id: datasetId,
          operation,
          dimensions: [dimension, ...(second ? [second] : [])],
          measure,
          aggregation,
          filters: {
            ...(filterDimension && filterValues
              ? {
                  [filterDimension]: filterValues
                    .split(",")
                    .map((v) => v.trim()),
                }
              : {}),
            ...(secondFilter && secondValues
              ? { [secondFilter]: secondValues.split(",").map((v) => v.trim()) }
              : {}),
          },
        })
      ).data,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const tables = [
    "dim_product",
    "dim_customer",
    "dim_store",
    "dim_date",
    "fact_sales",
  ];
  const positions = [
    { x: 0, y: 0 },
    { x: 510, y: 0 },
    { x: 0, y: 245 },
    { x: 510, y: 245 },
    { x: 250, y: 120 },
  ];
  const nodes = tables.map((name, i) => ({
    id: name,
    position: positions[i],
    data: {
      label: (
        <div className={`schema-node ${i === 4 ? "fact-node" : ""}`}>
          <div>
            <Database size={15} />
            <strong>{name}</strong>
          </div>
          <span>{number(stats.data?.counts[name])} records</span>
          <small>
            {name === "fact_sales"
              ? "transaction_id · dataset_id"
              : name === "dim_product"
                ? "product · category · price"
                : name === "dim_customer"
                  ? "customer · segment · location"
                  : name === "dim_store"
                    ? "store · city · region"
                    : "year · quarter · month · day"}
          </small>
        </div>
      ),
    },
    style: { background: "transparent", border: "none", width: 210 },
  }));
  const edges = tables.slice(0, 4).map((name) => ({
    id: name,
    source: name,
    target: "fact_sales",
    style: { stroke: "#a5b4fc", strokeWidth: 1.5 },
    markerEnd: { type: MarkerType.ArrowClosed, color: "#a5b4fc" },
  }));
  return (
    <>
      <PageHeading
        eyebrow="A SINGLE SOURCE OF RETAIL TRUTH"
        title="Data warehouse"
        description="Explore your PostgreSQL star schema and analyze transactions across dimensions."
      >
        <Badge tone="green">
          <Database size={12} />
          PostgreSQL · Star schema
        </Badge>
      </PageHeading>
      <DataGate>
        <div className="quality-grid five">
          {tables.map((t) => (
            <div className="quality-card" key={t}>
              <span>{t.replace("dim_", "").replace("fact_", "")} records</span>
              <strong>{number(stats.data?.counts[t])}</strong>
            </div>
          ))}
        </div>
        <Panel
          title="The retail star schema"
          description="Fact grain: one transaction line item. Product, customer and store dimensions are dataset-scoped."
          action={<Badge>Interactive · zoom & pan</Badge>}
        >
          <div className="schema-flow">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              fitView
              nodesDraggable
              nodesConnectable={false}
            >
              <Background color="#cbd5e1" gap={20} />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
        </Panel>
        <Panel
          title="OLAP workbench"
          description="Date: year → quarter → month → day · Product: category → subcategory → product · Store: region → city → store"
        >
          <div className="olap-controls">
            <Field label="Operation">
              <select
                value={operation}
                onChange={(e) => {
                  setOperation(e.target.value);
                  if (e.target.value === "drill-down") {
                    setDimension("category");
                    setSecond("product");
                  }
                  if (e.target.value === "roll-up") {
                    setDimension("category");
                    setSecond("");
                  }
                  if (e.target.value === "pivot") {
                    setDimension("category");
                    setSecond("month");
                  }
                }}
              >
                {["roll-up", "drill-down", "slice", "dice", "pivot"].map(
                  (v) => (
                    <option key={v}>{v}</option>
                  ),
                )}
              </select>
            </Field>
            <Field label="Dimension">
              <select
                value={dimension}
                onChange={(e) => setDimension(e.target.value)}
              >
                {dims.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <Field label="Second dimension">
              <select
                value={second}
                onChange={(e) => setSecond(e.target.value)}
              >
                <option value="">None</option>
                {dims
                  .filter((d) => d !== dimension)
                  .map((v) => (
                    <option key={v}>{v}</option>
                  ))}
              </select>
            </Field>
            <Field label="Measure">
              <select
                value={measure}
                onChange={(e) => setMeasure(e.target.value)}
              >
                {["sales_amount", "quantity", "transactions"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <Field label="Aggregation">
              <select
                value={aggregation}
                disabled={measure === "transactions"}
                onChange={(e) => setAggregation(e.target.value)}
              >
                {["sum", "avg", "count"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="olap-controls">
            <Field label="Slice / dice dimension">
              <select
                value={filterDimension}
                onChange={(e) => setFilterDimension(e.target.value)}
              >
                <option value="">No filter</option>
                {dims.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <Field label="Allowed values (comma-separated)">
              <input
                value={filterValues}
                onChange={(e) => setFilterValues(e.target.value)}
                placeholder="e.g. Dairy, Bakery"
              />
            </Field>
            {operation === "dice" && (
              <>
                <Field label="Second dice dimension">
                  <select
                    value={secondFilter}
                    onChange={(e) => setSecondFilter(e.target.value)}
                  >
                    <option value="">No second filter</option>
                    {dims
                      .filter((d) => d !== filterDimension)
                      .map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                  </select>
                </Field>
                <Field label="Second allowed values">
                  <input
                    value={secondValues}
                    onChange={(e) => setSecondValues(e.target.value)}
                    placeholder="e.g. 2025, 2026"
                  />
                </Field>
              </>
            )}
            <Button disabled={query.isPending} onClick={() => query.mutate()}>
              <Play size={15} />
              Execute OLAP
            </Button>
          </div>
          {query.data && (
            <>
              <DataTable
                rows={
                  query.data.pivot
                    ? Object.entries(query.data.pivot).map(
                        ([label, values]) => ({
                          [dimension]: label,
                          ...(values as object),
                        }),
                      )
                    : query.data.rows
                }
                columns={
                  query.data.pivot
                    ? [
                        { key: dimension, label: dimension },
                        ...[
                          ...new Set(
                            Object.values(query.data.pivot).flatMap((v) =>
                              Object.keys(v as object),
                            ),
                          ),
                        ].map((key) => ({ key, label: key })),
                      ]
                    : [
                        ...query.data.dimensions.map((key: string) => ({
                          key,
                          label: key,
                        })),
                        {
                          key: "value",
                          label: query.data.aggregation,
                          render: (r: any) => number(r.value, 2),
                        },
                      ]
                }
              />
              <details className="code-details">
                <summary>Inspect parameterized SQL</summary>
                <pre>{query.data.sql_template}</pre>
              </details>
            </>
          )}
        </Panel>
        <Panel
          title="Warehouse table explorer"
          description="Dataset-isolated previews of physical warehouse and operational tables"
          action={
            <select
              aria-label="Warehouse table"
              value={table}
              onChange={(e) => {
                setTable(e.target.value);
                setOffset(0);
              }}
            >
              {schema.data?.tables
                .filter((t: any) => t.name !== "system_logs")
                .map((t: any) => (
                  <option key={t.name}>{t.name}</option>
                ))}
            </select>
          }
        >
          <DataTable
            rows={rows.data?.items || []}
            columns={Object.keys(rows.data?.items[0] || {}).map((key) => ({
              key,
              label: key,
            }))}
          />
          <Pagination
            offset={offset}
            limit={15}
            total={rows.data?.total || 0}
            onChange={setOffset}
          />
        </Panel>
        <Panel
          title="Dataset lineage & storage"
          description="From the original source file to persisted warehouse facts"
        >
          <dl className="metadata-list">
            <dt>Source</dt>
            <dd>{stats.data?.lineage.source}</dd>
            <dt>SHA-256</dt>
            <dd className="mono break-all">{stats.data?.lineage.checksum}</dd>
            <dt>Database storage</dt>
            <dd>
              {stats.data?.database_bytes
                ? `${number(stats.data.database_bytes / 1024 / 1024, 2)} MB · all datasets`
                : "Not available"}
            </dd>
            <dt>Transformation</dt>
            <dd>
              Canonical mapping → validation → return separation → dimensions →
              atomic fact replacement
            </dd>
          </dl>
        </Panel>
      </DataGate>
    </>
  );
}

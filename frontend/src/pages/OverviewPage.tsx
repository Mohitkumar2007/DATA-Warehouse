import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Download,
  ShoppingBasket,
  Package,
  Wallet,
  Layers,
  Users,
  Store,
  Receipt,
  GitBranch,
  SlidersHorizontal,
  CalendarDays,
  Sparkles,
  ArrowRight,
  Info,
} from "lucide-react";
import { useApi, useWorkspace } from "../hooks/useWorkspace";
import {
  PageHeading,
  Panel,
  Badge,
  DataGate,
  Skeleton,
  ErrorState,
  DataTable,
} from "../components/shared";
import { Button } from "../components/ui/button";
import { TrendChart, Bars, Donut } from "../charts/Charts";
import { number, percent, compact } from "../utils/format";
import { download } from "../services/api";

export default function OverviewPage() {
  const { dataset, datasetId } = useWorkspace();
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState(false);
  const query = useApi(
    "overview",
    "/analytics/overview",
    filters,
    dataset?.status === "ready",
  );
  const data = query.data;
  const apply = (key: string, value: string) =>
    setFilters({ ...filters, [key]: value });
  const cards = [
    [
      "Total transactions",
      "transactions",
      ShoppingBasket,
      "Unique retail baskets",
    ],
    [
      "Products analyzed",
      "products",
      Package,
      "Distinct products in warehouse",
    ],
    ["Total revenue", "revenue", Wallet, "Value in source currency"],
    [
      "Average basket size",
      "avg_basket_size",
      Layers,
      "Distinct products per transaction",
    ],
    ["Unique customers", "customers", Users, "Identified customers"],
    ["Retail stores", "stores", Store, "Stores represented in the data"],
    [
      "Average order value",
      "average_order_value",
      Receipt,
      "Across priced orders",
    ],
    ["Association rules", "rules", GitBranch, "Persisted across all runs"],
  ];
  return (
    <>
      <PageHeading
        eyebrow="YOUR RETAIL COMMAND CENTER"
        title="Retail overview"
        description="Every transaction tells a story. Find the patterns that move your business."
      >
        <Button
          variant="outline"
          onClick={() =>
            download("/reports/export/pdf", { dataset_id: datasetId })
          }
          disabled={dataset?.status !== "ready"}
        >
          <Download size={15} />
          Export report
        </Button>
        <Button asChild>
          <Link to="/mining">
            <FlaskIcon />
            Run analysis
            <ArrowUpRight size={15} />
          </Link>
        </Button>
      </PageHeading>
      <DataGate>
        <div className="filter-bar">
          <div className="filter-bar-left">
            <span className="filter-label">
              <SlidersHorizontal size={15} />
              Filters
            </span>
            <span className="vertical-divider" />
            <CalendarDays size={15} />
            <input
              aria-label="Start date"
              type="date"
              value={filters.date_from || ""}
              onChange={(e) => apply("date_from", e.target.value)}
            />
            <span className="muted">—</span>
            <input
              aria-label="End date"
              type="date"
              value={filters.date_to || ""}
              onChange={(e) => apply("date_to", e.target.value)}
            />
            <select
              aria-label="Store filter"
              value={filters.store || ""}
              onChange={(e) => apply("store", e.target.value)}
            >
              <option value="">All stores</option>
              {data?.filters.stores.map((s: any) => (
                <option key={s.store_id} value={s.store_id}>
                  {s.store_name || s.store_id}
                </option>
              ))}
            </select>
            <select
              aria-label="Category filter"
              value={filters.category || ""}
              onChange={(e) => apply("category", e.target.value)}
            >
              <option value="">All categories</option>
              {data?.filters.categories.map((c: string) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              aria-label="Customer segment"
              value={filters.segment || ""}
              onChange={(e) => apply("segment", e.target.value)}
            >
              <option value="">All segments</option>
              {data?.filters.segments.map((c: string) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <button className="text-button" onClick={() => setFilters({})}>
            Reset filters
          </button>
        </div>
        {query.isLoading ? (
          <Skeleton />
        ) : query.error ? (
          <ErrorState error={query.error} />
        ) : (
          data && (
            <>
              <div className="kpi-grid">
                {cards.map(([label, key, Icon, caption], index) => {
                  const CardIcon = Icon as typeof ShoppingBasket;
                  const value = data.kpis[key as string];
                  return (
                    <div className="kpi-card" key={key as string}>
                      <div className="kpi-top">
                        <span>{label as string}</span>
                        <span className={`kpi-icon kpi-icon-${index % 4}`}>
                          <CardIcon size={17} />
                        </span>
                      </div>
                      <div
                        className={`kpi-value ${key === "revenue" ? "revenue-value" : ""}`}
                        title={number(value, 2)}
                      >
                        <span className="number-full">
                          {number(
                            value,
                            [
                              "avg_basket_size",
                              "average_order_value",
                              "revenue",
                            ].includes(key as string)
                              ? 2
                              : 0,
                          )}
                        </span>
                        {key === "revenue" && (
                          <span className="number-compact">
                            {compact(value)}
                          </span>
                        )}
                        {key === "avg_basket_size" && <small>items</small>}
                      </div>
                      <div className="kpi-caption">
                        <span className="tiny-dot" />
                        {caption as string}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="insight-banner">
                <div className="insight-spark">
                  <Sparkles size={20} />
                </div>
                <div>
                  <strong>Your baskets hold your next opportunity.</strong>
                  <p>
                    Discover product combinations, uncover cross-selling
                    opportunities, and turn patterns into retail strategies.
                  </p>
                </div>
                <Link to="/rules">
                  Explore associations
                  <ArrowRight size={16} />
                </Link>
              </div>
              <div className="chart-grid overview-first">
                <Panel
                  title="Sales performance"
                  description="Monthly revenue across your selected transactions"
                  action={
                    <Badge tone="indigo">
                      <span className="tiny-dot" />
                      Sales value
                    </Badge>
                  }
                >
                  <TrendChart data={data.monthly_sales} />
                  <div className="chart-footnote">
                    <Info size={12} />
                    Revenue uses available source pricing. Coverage:{" "}
                    {percent(data.pricing_coverage)}.
                  </div>
                </Panel>
                <Panel
                  title="Category contribution"
                  description="Sales mix by product category"
                >
                  <Donut data={data.categories} />
                </Panel>
              </div>
              <div className="chart-grid">
                <Panel
                  title="Most frequently purchased"
                  description="Top products by distinct transaction count"
                  action={
                    <Link className="text-button" to="/warehouse">
                      View products
                      <ArrowUpRight size={13} />
                    </Link>
                  }
                >
                  <Bars
                    data={data.top_products.slice(0, 7)}
                    x="product_name"
                    y="frequency"
                    horizontal
                  />
                </Panel>
                <Panel
                  title="Basket size distribution"
                  description="How many distinct products go into each basket?"
                  action={<Badge>Products / basket</Badge>}
                >
                  <Bars
                    data={data.basket_distribution}
                    x="size"
                    y="transactions"
                    color="#818cf8"
                  />
                </Panel>
              </div>
              <Panel
                title="Product performance"
                description="Your most purchased products, with source pricing where available"
                action={
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setExpanded(!expanded)}
                  >
                    {expanded ? "Show less" : "More analytics"}
                    <ArrowRight size={14} />
                  </Button>
                }
              >
                <DataTable
                  rows={data.top_products}
                  columns={[
                    {
                      key: "rank",
                      label: "#",
                      render: (_, i) => (
                        <span className="row-number">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                      ),
                    },
                    {
                      key: "product_name",
                      label: "Product",
                      render: (r) => (
                        <span className="product-cell">
                          <span className="product-icon">
                            <Package size={15} />
                          </span>
                          <strong>{r.product_name}</strong>
                        </span>
                      ),
                    },
                    { key: "product_id", label: "Product ID" },
                    {
                      key: "frequency",
                      label: "Transactions",
                      render: (r) => number(r.frequency),
                    },
                    {
                      key: "revenue",
                      label: "Revenue · source currency",
                      render: (r) => number(r.revenue, 2),
                    },
                    {
                      key: "reach",
                      label: "Basket reach",
                      render: (r) => (
                        <div className="reach-cell">
                          <span>
                            {percent(r.frequency / data.kpis.transactions)}
                          </span>
                          <div>
                            <i
                              style={{
                                width: `${(r.frequency / data.kpis.transactions) * 100}%`,
                              }}
                            />
                          </div>
                        </div>
                      ),
                    },
                  ]}
                />
              </Panel>
              {expanded && (
                <>
                  <div className="chart-grid">
                    <Panel title="Daily activity">
                      <TrendChart
                        data={data.daily_transactions}
                        x="full_date"
                        y="transactions"
                      />
                    </Panel>
                    <Panel title="Store activity">
                      <Bars
                        data={data.stores}
                        x="store_id"
                        y="transactions"
                        color="#10b981"
                      />
                    </Panel>
                    <Panel title="Products by revenue">
                      <Bars
                        data={data.top_revenue}
                        x="product_name"
                        y="revenue"
                        horizontal
                      />
                    </Panel>
                    <Panel title="Weekday and weekend behavior">
                      <Bars
                        data={data.weekday_weekend.map((d: any) => ({
                          name: d.is_weekend ? "Weekend" : "Weekday",
                          value: d.transactions,
                        }))}
                      />
                    </Panel>
                  </div>
                  <Panel
                    title="Hourly purchasing activity"
                    description="Unique transactions by weekday and hour; only available with source timestamps"
                  >
                    {data.hourly.length ? (
                      <div className="hourly-grid">
                        {data.hourly.map((d: any) => (
                          <div
                            key={`${d.day_of_week}-${d.hour}`}
                            title={`${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d.day_of_week]} ${d.hour}:00 · ${d.transactions} transactions`}
                            style={{
                              background: `rgba(99,102,241,${0.1 + (0.9 * d.transactions) / Math.max(...data.hourly.map((x: any) => x.transactions))})`,
                            }}
                          >
                            <span>
                              {
                                [
                                  "Mon",
                                  "Tue",
                                  "Wed",
                                  "Thu",
                                  "Fri",
                                  "Sat",
                                  "Sun",
                                ][d.day_of_week]
                              }{" "}
                              {d.hour}h
                            </span>
                            <strong>{d.transactions}</strong>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="muted">
                        Not available · source timestamps are required.
                      </p>
                    )}
                  </Panel>
                </>
              )}
            </>
          )
        )}
      </DataGate>
    </>
  );
}
function FlaskIcon() {
  return <Sparkles size={15} />;
}

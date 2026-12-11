import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie,
  ScatterChart,
  Scatter,
  ZAxis,
} from "recharts";
import { compact } from "../utils/format";
import { Empty } from "../components/shared";
import type { Row } from "../types";
export const palette = [
  "#6366f1",
  "#10b981",
  "#a78bfa",
  "#38bdf8",
  "#fbbf24",
  "#fb7185",
  "#2dd4bf",
  "#818cf8",
  "#f97316",
  "#94a3b8",
];
const tooltipStyle = {
  border: "1px solid var(--border)",
  borderRadius: 10,
  background: "var(--surface)",
  fontSize: 12,
  color: "var(--text)",
  boxShadow: "0 8px 28px #00000010",
};
export function TrendChart({
  data,
  x = "period",
  y = "value",
  secondary = false,
}: {
  data: Row[];
  x?: string;
  y?: string;
  secondary?: boolean;
}) {
  if (!data.length || data.every((d) => d[y] == null))
    return (
      <Empty
        title="Trend unavailable"
        description="This dataset does not include the required dates or prices."
      />
    );
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 15, right: 12, bottom: 0, left: -12 }}
        >
          <defs>
            <linearGradient id={`gradient-${y}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.19} />
              <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 5"
            vertical={false}
            stroke="var(--border)"
          />
          <XAxis
            dataKey={x}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            minTickGap={25}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            tickFormatter={compact}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value: any) =>
              Number(value).toLocaleString("en-IN", {
                maximumFractionDigits: 2,
              })
            }
          />
          <Area
            name={y === "value" ? "Sales value" : "Transactions"}
            type="monotone"
            dataKey={y}
            stroke="#6366f1"
            strokeWidth={2.5}
            fill={`url(#gradient-${y})`}
            activeDot={{ r: 5, strokeWidth: 3, stroke: "var(--surface)" }}
          />
          {secondary && (
            <Area
              type="monotone"
              dataKey="transactions"
              stroke="#10b981"
              fill="transparent"
              strokeWidth={2}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Bars({
  data,
  x = "name",
  y = "value",
  horizontal = false,
  color = "#6366f1",
}: {
  data: Row[];
  x?: string;
  y?: string;
  horizontal?: boolean;
  color?: string;
}) {
  if (!data.length || data.every((d) => d[y] == null))
    return (
      <Empty
        title="No chart data"
        description="The selected metric is unavailable for this dataset."
      />
    );
  return (
    <div className="chart">
      <ResponsiveContainer>
        <BarChart
          data={data}
          layout={horizontal ? "vertical" : "horizontal"}
          margin={{ left: horizontal ? 18 : -15, right: 20, top: 8, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 5"
            horizontal={!horizontal}
            vertical={horizontal}
            stroke="var(--border)"
          />
          {horizontal ? (
            <>
              <XAxis
                type="number"
                tickFormatter={compact}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
              />
              <YAxis
                dataKey={x}
                type="category"
                width={105}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
            </>
          ) : (
            <>
              <XAxis
                dataKey={x}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={compact}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
            </>
          )}
          <Tooltip contentStyle={tooltipStyle} />
          <Bar
            dataKey={y}
            fill={color}
            radius={horizontal ? [0, 5, 5, 0] : [5, 5, 0, 0]}
            maxBarSize={26}
          >
            {data.map((_, i) => (
              <Cell
                key={i}
                fill={horizontal ? palette[i % palette.length] : color}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Donut({ data }: { data: Row[] }) {
  if (!data.length || data.every((d) => d.value == null))
    return (
      <Empty
        title="Category sales unavailable"
        description="Category and pricing information are required."
      />
    );
  return (
    <div className="donut-layout">
      <div className="donut-chart">
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="category"
              innerRadius="63%"
              outerRadius="90%"
              paddingAngle={3}
              stroke="none"
            >
              {data.map((_, i) => (
                <Cell key={i} fill={palette[i % palette.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-legend">
        {data.map((d, i) => (
          <div key={d.category}>
            <i style={{ background: palette[i % palette.length] }} />
            <span>{d.category}</span>
            <strong>{compact(d.value)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
export function RuleScatter({ rules }: { rules: Row[] }) {
  return (
    <div className="chart">
      <ResponsiveContainer>
        <ScatterChart margin={{ left: 0, right: 18, top: 15, bottom: 20 }}>
          <CartesianGrid strokeDasharray="3 5" stroke="var(--border)" />
          <XAxis
            type="number"
            dataKey="support"
            name="Support"
            tickFormatter={(v) => `${(v * 100).toFixed(0)}%`}
            label={{
              value: "Support",
              position: "insideBottom",
              offset: -12,
              fill: "var(--muted)",
              fontSize: 11,
            }}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
          />
          <YAxis
            type="number"
            dataKey="confidence"
            name="Confidence"
            tickFormatter={(v) => `${(v * 100).toFixed(0)}%`}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
          />
          <ZAxis type="number" dataKey="lift" range={[35, 180]} name="Lift" />
          <Tooltip contentStyle={tooltipStyle} />
          <Scatter
            name="WEKA rules"
            data={rules}
            fill="#6366f1"
            opacity={0.7}
          />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
export function histogram(values: number[], bins = 10) {
  if (!values.length) return [];
  const min = Math.min(...values),
    max = Math.max(...values),
    step = (max - min || 1) / bins;
  return Array.from({ length: bins }, (_, i) => ({
    range: `${(min + i * step).toFixed(2)}`,
    count: values.filter(
      (v) => Math.min(bins - 1, Math.floor((v - min) / step)) === i,
    ).length,
  }));
}

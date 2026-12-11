import type { ReactNode } from "react";
import {
  ArrowUpRight,
  AlertCircle,
  Database,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ArrowDownUp,
  CheckCircle2,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useWorkspace } from "../hooks/useWorkspace";
import { Button } from "./ui/button";
import { errorMessage } from "../services/api";
import type { Row } from "../types";

export function PageHeading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="heading-actions">{children}</div>
    </div>
  );
}
export function Panel({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <div className="panel-header">
          <div>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="panel-content">{children}</div>
    </section>
  );
}
export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
export function Status({ status }: { status: string }) {
  return (
    <Badge
      tone={
        status === "completed" || status === "ready"
          ? "green"
          : status === "failed"
            ? "red"
            : "indigo"
      }
    >
      {status === "running" ? (
        <Loader2 size={11} className="spin" />
      ) : status === "completed" ? (
        <CheckCircle2 size={11} />
      ) : null}
      {status}
    </Badge>
  );
}
export function Skeleton() {
  return (
    <div className="skeleton-grid" aria-label="Loading analytics">
      {Array.from({ length: 6 }, (_, i) => (
        <div className="skeleton" key={i} />
      ))}
    </div>
  );
}
export function ErrorState({ error }: { error: unknown }) {
  return (
    <div role="alert" className="error-state">
      <AlertCircle size={22} />
      <div>
        <h3>We couldn’t load this view</h3>
        <p>{errorMessage(error)}</p>
      </div>
      <Button variant="outline" onClick={() => window.location.reload()}>
        Retry
      </Button>
    </div>
  );
}
export function Empty({
  title = "No results yet",
  description = "Run an experiment to discover your first product associations.",
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Database size={26} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function DataGate({ children }: { children: ReactNode }) {
  const { dataset, datasetsLoading, datasetsError } = useWorkspace();
  if (datasetsLoading) return <Skeleton />;
  if (datasetsError) return <ErrorState error={datasetsError} />;
  if (!dataset)
    return (
      <Empty
        title="Your next insight starts with data"
        description="Upload a transaction dataset or generate the reproducible synthetic retail universe."
        action={
          <Button asChild>
            <Link to="/datasets">
              Add a dataset <ArrowUpRight size={15} />
            </Link>
          </Button>
        }
      />
    );
  if (dataset.status !== "ready")
    return (
      <Empty
        title="Prepare your dataset"
        description="Map your columns and run the ETL pipeline to populate your retail warehouse."
        action={
          <Button asChild>
            <Link to="/etl">Open ETL pipeline</Link>
          </Button>
        }
      />
    );
  return children;
}
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>
        {label}
        {hint && (
          <span className="field-hint" title={hint}>
            ⓘ
          </span>
        )}
      </span>
      {children}
    </label>
  );
}
export interface Column {
  key: string;
  label: string;
  render?: (row: Row, index: number) => ReactNode;
  title?: string;
}
export function DataTable({
  columns,
  rows,
  onRowClick,
  sort,
  onSort,
}: {
  columns: Column[];
  rows: Row[];
  onRowClick?: (row: Row) => void;
  sort?: string;
  onSort?: (key: string) => void;
}) {
  if (!rows.length)
    return (
      <Empty
        title="No matching records"
        description="Adjust your filters or complete a processing job."
      />
    );
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} title={c.title}>
                {onSort ? (
                  <button
                    className="sort-heading"
                    onClick={() => onSort(c.key)}
                  >
                    {c.label}
                    <ArrowDownUp
                      size={12}
                      className={sort === c.key ? "text-indigo" : ""}
                    />
                  </button>
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={row.id || row.product_id || index}
              onClick={() => onRowClick?.(row)}
              className={onRowClick ? "clickable" : ""}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={(e) => {
                if (e.key === "Enter") onRowClick?.(row);
              }}
            >
              {columns.map((c) => (
                <td key={c.key}>
                  {c.render ? (
                    c.render(row, index)
                  ) : row[c.key] == null ? (
                    <span className="muted">Not available</span>
                  ) : typeof row[c.key] === "object" ? (
                    JSON.stringify(row[c.key])
                  ) : (
                    String(row[c.key])
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pagination({
  offset,
  limit,
  total,
  onChange,
}: {
  offset: number;
  limit: number;
  total: number;
  onChange: (offset: number) => void;
}) {
  return (
    <div className="pagination">
      <span>
        {total ? offset + 1 : 0}–{Math.min(offset + limit, total)} of {total}{" "}
        records
      </span>
      <div>
        <Button
          variant="outline"
          size="sm"
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - limit))}
        >
          <ChevronLeft size={15} />
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={offset + limit >= total}
          onClick={() => onChange(offset + limit)}
        >
          Next
          <ChevronRight size={15} />
        </Button>
      </div>
    </div>
  );
}
export function Progress({ value }: { value: number }) {
  return (
    <div className="progress">
      <div style={{ width: `${value}%` }} />
    </div>
  );
}

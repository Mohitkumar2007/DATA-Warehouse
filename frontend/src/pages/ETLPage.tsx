import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  ArrowRight,
  Play,
  CheckCircle2,
  UploadCloud,
  WandSparkles,
  Database,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import { useApi, useWorkspace } from "../hooks/useWorkspace";
import { api, download, errorMessage } from "../services/api";
import {
  PageHeading,
  Panel,
  Field,
  DataTable,
  Status,
  Progress,
  Badge,
  Empty,
} from "../components/shared";
import { Button } from "../components/ui/button";
import { number, shortDate } from "../utils/format";
const fields = [
  "transaction_id",
  "product_id",
  "product_name",
  "transaction_date",
  "customer_id",
  "store_id",
  "category",
  "subcategory",
  "quantity",
  "unit_price",
  "discount",
  "customer_name",
  "age_group",
  "location",
  "store_name",
  "city",
  "region",
];
export default function ETLPage() {
  const { dataset, datasetId, refresh } = useWorkspace();
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [dayFirst, setDayFirst] = useState(false);
  const jobs = useApi("etl", "/etl/jobs", {}, true, true);
  useEffect(() => {
    setMapping(dataset?.mapping || {});
  }, [datasetId]);
  const run = useMutation({
    mutationFn: async () =>
      (
        await api.post("/etl/run", {
          dataset_id: datasetId,
          mapping,
          day_first: dayFirst,
        })
      ).data,
    onSuccess: () => {
      toast.success("ETL job queued. The worker will process it.");
      void jobs.refetch();
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const active = jobs.data?.items.some((j: any) =>
    ["queued", "running"].includes(j.status),
  );
  const quality = dataset?.quality || {};
  return (
    <>
      <PageHeading
        eyebrow="EXTRACT · TRANSFORM · LOAD"
        title="ETL pipeline"
        description="Turn raw transactions into a clean, traceable retail warehouse."
      >
        <Button
          disabled={!dataset || active || run.isPending}
          onClick={() => run.mutate()}
        >
          <Play size={15} />
          {active ? "Processing dataset..." : "Run ETL pipeline"}
        </Button>
      </PageHeading>
      {!dataset ? (
        <Empty
          title="Add a dataset first"
          description="Upload a CSV, Excel or ARFF dataset from Dataset Management."
        />
      ) : (
        <>
          <div className="pipeline-steps">
            {[
              [UploadCloud, "Extract", "Validated source files"],
              [WandSparkles, "Transform", "Clean and normalize"],
              [Database, "Load", "Populate star schema"],
            ].map(([Icon, title, desc], i) => {
              const StepIcon = Icon as typeof Database;
              return (
                <div className="pipeline-step" key={i}>
                  <span>
                    <StepIcon size={22} />
                  </span>
                  <div>
                    <strong>{title as string}</strong>
                    <p>{desc as string}</p>
                  </div>
                  {i < 2 && <ArrowRight size={20} />}
                </div>
              );
            })}
          </div>
          <Panel
            title="Column mapping"
            description="Map source columns to canonical fields. Only transaction ID and a product identifier/name are required."
            action={<Badge tone="indigo">Auto-detected</Badge>}
          >
            <div className="mapping-grid">
              {fields.map((field) => (
                <Field
                  label={
                    field.replaceAll("_", " ") +
                    (field === "transaction_id" ? " *" : "")
                  }
                  key={field}
                >
                  <select
                    value={mapping[field] || ""}
                    onChange={(e) => {
                      const next = { ...mapping };
                      if (e.target.value) next[field] = e.target.value;
                      else delete next[field];
                      setMapping(next);
                    }}
                  >
                    <option value="">Unavailable / not provided</option>
                    {dataset.columns.map((column) => (
                      <option key={column} value={column}>
                        {column}
                      </option>
                    ))}
                  </select>
                </Field>
              ))}
            </div>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={dayFirst}
                onChange={(e) => setDayFirst(e.target.checked)}
              />
              Interpret ambiguous dates as day/month/year
            </label>
            <div className="notice">
              <CheckCircle2 size={18} />
              <p>
                Repeat ETL atomically replaces this dataset’s warehouse records
                and invalidates earlier mining runs. Returns, cancellations and
                invalid records are retained in a separate exclusion report.
              </p>
            </div>
          </Panel>
          {quality.original_records && (
            <>
              <div className="quality-grid">
                {[
                  ["Original records", "original_records"],
                  ["Cleaned records", "cleaned_records"],
                  ["Duplicates", "duplicate_records"],
                  ["Missing values", "missing_values"],
                  ["Rejected records", "rejected_records"],
                  ["Transactions", "unique_transactions"],
                  ["Products", "unique_products"],
                  ["Processing time (s)", "duration_seconds"],
                ].map(([label, key]) => (
                  <div className="quality-card" key={key}>
                    <span>{label}</span>
                    <strong>
                      {number(quality[key], key === "duration_seconds" ? 3 : 0)}
                    </strong>
                  </div>
                ))}
              </div>
              <div className="flex-row">
                <Badge tone="amber">
                  Returns: {number(quality.return_records)}
                </Badge>
                <Badge tone="amber">
                  Cancelled: {number(quality.cancelled_records)}
                </Badge>
                <Badge>Invalid dates: {number(quality.invalid_dates)}</Badge>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => download(`/datasets/${datasetId}/excluded`)}
                >
                  <Download size={14} />
                  Exclusion report
                </Button>
              </div>
            </>
          )}
          <Panel
            title="Execution history"
            description="Durable ETL jobs and their observed status"
          >
            <DataTable
              rows={jobs.data?.items || []}
              columns={[
                {
                  key: "id",
                  label: "Job",
                  render: (r) => (
                    <span className="mono">{r.id.slice(0, 8)}</span>
                  ),
                },
                {
                  key: "status",
                  label: "Status",
                  render: (r) => <Status status={r.status} />,
                },
                {
                  key: "progress",
                  label: "Progress",
                  render: (r) => (
                    <div className="table-progress">
                      <Progress value={r.progress} />
                      <span>{r.progress}%</span>
                    </div>
                  ),
                },
                {
                  key: "created_at",
                  label: "Created",
                  render: (r) => shortDate(r.created_at),
                },
                {
                  key: "statistics",
                  label: "Cleaned rows",
                  render: (r) => number(r.statistics.cleaned_records),
                },
                {
                  key: "error",
                  label: "Details",
                  render: (r) => (
                    <span className={r.error ? "text-red" : "muted"}>
                      {r.error || "—"}
                    </span>
                  ),
                },
              ]}
            />
          </Panel>
        </>
      )}
    </>
  );
}

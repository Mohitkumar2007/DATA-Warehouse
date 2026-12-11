import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  UploadCloud,
  Plus,
  Sparkles,
  Database,
  FileSpreadsheet,
  Eye,
  Download,
  Trash2,
  ArrowRight,
  ShieldCheck,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { useWorkspace, useApi } from "../hooks/useWorkspace";
import { api, download, errorMessage } from "../services/api";
import {
  PageHeading,
  Panel,
  Badge,
  DataTable,
  Status,
  Field,
  ErrorState,
  Skeleton,
} from "../components/shared";
import { Dialog } from "../components/ui/dialog";
import { Button } from "../components/ui/button";
import { Bars } from "../charts/Charts";
import { number, shortDate } from "../utils/format";
import type { Dataset } from "../types";

export default function DatasetsPage() {
  const {
    dataset,
    datasetId,
    datasets,
    setDatasetId,
    refresh,
    datasetsLoading,
    datasetsError,
  } = useWorkspace();
  const cache = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [generate, setGenerate] = useState(false);
  const [preview, setPreview] = useState(false);
  const [previewId, setPreviewId] = useState("");
  const previewDataset = datasets.find((d) => d.id === previewId) || dataset;
  const [deleting, setDeleting] = useState<Dataset>();
  const [seed, setSeed] = useState(42);
  const [transactions, setTransactions] = useState(10000);
  const [name, setName] = useState("Retail universe · Synthetic");
  const [progress, setProgress] = useState(0);
  const raw = useApi(
    "preview",
    `/datasets/${previewDataset?.id}/preview`,
    {},
    preview,
  );
  const profile = useApi("profile", `/datasets/${datasetId}/profile`);
  const created = async (data: Dataset) => {
    await cache.invalidateQueries({ queryKey: ["datasets"] });
    setDatasetId(data.id);
    toast.success("Dataset added. Map columns and run ETL.");
    setGenerate(false);
  };
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return (
        await api.post("/datasets/upload", form, {
          onUploadProgress: (e) =>
            setProgress(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
        })
      ).data;
    },
    onSuccess: created,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const generator = useMutation({
    mutationFn: async () =>
      (await api.post("/datasets/generate", { seed, transactions, name })).data,
    onSuccess: created,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const sample = useMutation({
    mutationFn: async () =>
      (await api.post("/datasets/sample/supermarket")).data,
    onSuccess: created,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: async () => api.delete(`/datasets/${deleting?.id}`),
    onSuccess: () => {
      refresh();
      setDeleting(undefined);
      toast.success("Dataset and related warehouse records deleted.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const uploadFile = (file?: File) => {
    if (file) {
      if (file.size > 50 * 1024 * 1024) {
        toast.error("Files must be 50 MB or smaller.");
        return;
      }
      upload.mutate(file);
    }
  };
  return (
    <>
      <PageHeading
        eyebrow="THE FOUNDATION OF EVERY INSIGHT"
        title="Dataset management"
        description="Bring your retail data together. Keep its origin, quality, and lineage clear."
      >
        <Button variant="outline" onClick={() => setGenerate(true)}>
          <Sparkles size={15} />
          Generate synthetic
        </Button>
        <Button onClick={() => input.current?.click()}>
          <Plus size={16} />
          Upload dataset
        </Button>
      </PageHeading>
      <input
        ref={input}
        type="file"
        accept=".csv,.xlsx,.xls,.arff"
        className="sr-only"
        aria-label="Upload retail dataset"
        onChange={(e) => {
          uploadFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div
        className={`upload-zone ${drag ? "dragging" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          uploadFile(e.dataTransfer.files[0]);
        }}
      >
        <div className="upload-icon">
          <UploadCloud size={28} />
        </div>
        <div>
          <h3>
            {upload.isPending
              ? `Uploading & profiling · ${progress}% transferred`
              : "A new dataset. A new perspective."}
          </h3>
          <p>
            Drag a transaction file here, or{" "}
            <button
              className="text-button"
              disabled={upload.isPending}
              onClick={() => input.current?.click()}
            >
              browse files
            </button>
          </p>
          <span>CSV, XLSX, XLS or basket ARFF · up to 50 MB</span>
        </div>
        <Badge tone="green">
          <ShieldCheck size={12} />
          Local data storage
        </Badge>
      </div>
      <div className="section-label">
        YOUR DATASETS <span>{datasets.length}</span>
      </div>
      {datasetsLoading ? (
        <Skeleton />
      ) : datasetsError ? (
        <ErrorState error={datasetsError} />
      ) : (
        <div className="dataset-grid">
          {datasets.map((d) => (
            <div
              className={`dataset-card ${datasetId === d.id ? "selected" : ""}`}
              key={d.id}
            >
              <div className="dataset-card-top">
                <span className="dataset-icon">
                  <FileSpreadsheet size={23} />
                </span>
                <Status status={d.status} />
              </div>
              <button
                className="dataset-card-title"
                onClick={() => setDatasetId(d.id)}
              >
                {d.name}
              </button>
              <p>{d.source}</p>
              <div className="dataset-meta">
                <span>
                  {number(d.quality.original_records || d.profile.records)} rows
                </span>
                <span>{shortDate(d.created_at)}</span>
              </div>
              <div className="dataset-card-bottom">
                <Badge tone={d.synthetic ? "amber" : "neutral"}>
                  {d.synthetic
                    ? "Synthetic · seed " + d.seed
                    : "Uploaded / real source"}
                </Badge>
                <div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Preview ${d.name}`}
                    onClick={() => {
                      setPreviewId(d.id);
                      setPreview(true);
                    }}
                  >
                    <Eye size={15} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Download ${d.name}`}
                    onClick={() => download(`/datasets/${d.id}/download`)}
                  >
                    <Download size={15} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${d.name}`}
                    onClick={() => setDeleting(d)}
                  >
                    <Trash2 size={15} />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {dataset && (
        <div className="chart-grid">
          <Panel
            title="Data quality profile"
            description={`Selected dataset · ${dataset.name}`}
            action={
              <Button asChild size="sm">
                <Link to="/etl">
                  Configure ETL
                  <ArrowRight size={14} />
                </Link>
              </Button>
            }
          >
            {profile.isLoading ? (
              <Skeleton />
            ) : (
              <>
                <div className="stat-strip">
                  <div>
                    <strong>{number(profile.data?.profile.records)}</strong>
                    <span>Source records</span>
                  </div>
                  <div>
                    <strong>{number(profile.data?.profile.duplicates)}</strong>
                    <span>Exact duplicates</span>
                  </div>
                  <div>
                    <strong>{profile.data?.profile.columns.length}</strong>
                    <span>Source columns</span>
                  </div>
                </div>
                <Bars
                  data={(profile.data?.profile.columns || [])
                    .filter((c: any) => c.missing > 0)
                    .map((c: any) => ({ name: c.name, value: c.missing }))}
                  horizontal
                />
              </>
            )}
          </Panel>
          <Panel
            title="Dataset provenance"
            description="Trace every insight back to its source"
          >
            <dl className="metadata-list">
              <dt>Source</dt>
              <dd>{dataset.source}</dd>
              <dt>Dataset ID</dt>
              <dd className="mono">{datasetId}</dd>
              <dt>Created</dt>
              <dd>{shortDate(dataset.created_at)}</dd>
              <dt>Data type</dt>
              <dd>
                {dataset.synthetic
                  ? "Deterministic synthetic transactions"
                  : "Real / user-provided data"}
              </dd>
              <dt>Missing metadata</dt>
              <dd>Remains unavailable; never fabricated</dd>
              <dt>SHA-256</dt>
              <dd className="mono break-all">{dataset.checksum}</dd>
            </dl>
            <div className="notice">
              <Info size={16} />
              <p>
                {dataset.synthetic
                  ? "This dataset is synthetic. Purchasing patterns are designed for reproducible demonstrations and must not be presented as real business evidence."
                  : "Missing customers, stores, dates and prices are preserved as unavailable."}
              </p>
            </div>
          </Panel>
        </div>
      )}
      <Panel
        title="Explore a sample"
        description="Use the official WEKA market-basket dataset, or upload UCI Online Retail with automatic column detection."
      >
        <div className="sample-row">
          <div className="sample-symbol">W</div>
          <div>
            <strong>WEKA supermarket.arff</strong>
            <p>
              Presence-only supermarket baskets · no fabricated revenue or
              customer information
            </p>
          </div>
          <Button
            variant="outline"
            disabled={sample.isPending}
            onClick={() => sample.mutate()}
          >
            {sample.isPending ? "Loading..." : "Load supermarket"}
            <ArrowRight size={14} />
          </Button>
        </div>
        <div className="sample-row">
          <div className="sample-symbol green">
            <Database size={23} />
          </div>
          <div>
            <strong>UCI Online Retail</strong>
            <p>
              Upload the original workbook. InvoiceNo, StockCode, Description
              and other fields are detected automatically.
            </p>
          </div>
          <Button variant="ghost" asChild>
            <a
              href="https://archive.ics.uci.edu/dataset/352/online+retail"
              target="_blank"
              rel="noreferrer"
            >
              Get dataset
              <ArrowRight size={14} />
            </a>
          </Button>
        </div>
      </Panel>
      <Dialog
        open={generate}
        onOpenChange={setGenerate}
        title="Create your retail universe"
        description="Reproducible synthetic data with meaningful purchasing relationships"
      >
        <div className="form-stack">
          <Field label="Dataset name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={200}
            />
          </Field>
          <div className="form-grid">
            <Field label="Transactions">
              <input
                type="number"
                min={100}
                max={100000}
                value={transactions}
                onChange={(e) => setTransactions(Number(e.target.value))}
              />
            </Field>
            <Field label="Random seed">
              <input
                type="number"
                min={0}
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value))}
              />
            </Field>
          </div>
          <div className="notice">
            <Sparkles size={18} />
            <p>
              100 products · 10 categories · up to 1,000 customers · 5 stores ·
              12 months. Includes bread & butter, milk & cereal, tea & sugar and
              more.
            </p>
          </div>
          <Button
            disabled={generator.isPending || !name}
            onClick={() => generator.mutate()}
          >
            {generator.isPending
              ? "Generating transactions..."
              : "Generate dataset"}
          </Button>
        </div>
      </Dialog>
      <Dialog
        open={preview}
        onOpenChange={setPreview}
        title="Source data preview"
        description={previewDataset?.name}
      >
        {raw.isLoading ? (
          <Skeleton />
        ) : raw.error ? (
          <ErrorState error={raw.error} />
        ) : (
          <DataTable
            columns={(raw.data?.columns || []).map((c: string) => ({
              key: c,
              label: c,
            }))}
            rows={raw.data?.items || []}
          />
        )}
      </Dialog>
      <Dialog
        open={!!deleting}
        onOpenChange={(v) => {
          if (!v) setDeleting(undefined);
        }}
        title="Delete dataset?"
        description="This permanently removes its facts, dimensions, mining runs, recommendations and reports."
      >
        <p>
          <strong>{deleting?.name}</strong> will be removed from your workspace.
        </p>
        <div className="dialog-actions">
          <Button variant="outline" onClick={() => setDeleting(undefined)}>
            Keep dataset
          </Button>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Delete dataset
          </Button>
        </div>
      </Dialog>
    </>
  );
}

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Database,
  ShieldCheck,
  Server,
  ExternalLink,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "../services/api";
import {
  PageHeading,
  Panel,
  Badge,
  Field,
  ErrorState,
} from "../components/shared";
import { Button } from "../components/ui/button";
export default function SettingsPage() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: async () => (await api.get("/health")).data,
  });
  const [theme, setTheme] = useState(
    localStorage.getItem("basketiq-theme") || "light",
  );
  const save = () => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("basketiq-theme", theme);
    toast.success("Appearance saved on this device.");
    window.dispatchEvent(new Event("basketiq-theme-change"));
  };
  return (
    <>
      <PageHeading
        eyebrow="YOUR WORKSPACE, YOUR WAY"
        title="Settings"
        description="Inspect your system, configure appearance, and understand your local deployment."
      >
        <Button variant="outline" onClick={() => health.refetch()}>
          <RefreshCw size={15} />
          Check connection
        </Button>
      </PageHeading>
      <div className="chart-grid">
        <Panel
          title="System connections"
          description="Live backend health and warehouse connectivity"
        >
          {health.error ? (
            <ErrorState error={health.error} />
          ) : (
            <div className="connection-list">
              <div>
                <span className="connection-icon">
                  <Server size={20} />
                </span>
                <div>
                  <strong>FastAPI backend</strong>
                  <p>REST API · OpenAPI documentation</p>
                </div>
                <Badge tone={health.data ? "green" : "neutral"}>
                  {health.data ? "Connected" : "Checking"}
                </Badge>
              </div>
              <div>
                <span className="connection-icon">
                  <Database size={20} />
                </span>
                <div>
                  <strong>Data warehouse</strong>
                  <p>{health.data?.database || "Awaiting connection"}</p>
                </div>
                <Badge tone={health.data ? "green" : "neutral"}>
                  {health.data ? "Connected" : "Checking"}
                </Badge>
              </div>
              <div>
                <span className="connection-icon weka">W</span>
                <div>
                  <strong>WEKA Java engine</strong>
                  <p>
                    Version {health.data?.weka_version || "3.8.6"} · Apriori /
                    FP-Growth
                  </p>
                </div>
                <Badge tone={health.data?.weka_jar_present ? "green" : "amber"}>
                  {health.data?.weka_jar_present ? "Built" : "Build required"}
                </Badge>
              </div>
            </div>
          )}
        </Panel>
        <Panel
          title="Appearance"
          description="A focused interface, in your preferred color theme"
        >
          <Field label="Color theme">
            <select value={theme} onChange={(e) => setTheme(e.target.value)}>
              <option value="light">Light · clear and spacious</option>
              <option value="dark">Dark · comfortable after hours</option>
            </select>
          </Field>
          <div className="theme-previews">
            <button
              aria-label="Select light theme"
              onClick={() => setTheme("light")}
              className={`theme-preview light-preview ${theme === "light" ? "selected" : ""}`}
            >
              <span />
              <div>
                <i />
                <i />
                <i />
              </div>
              <strong>Light</strong>
            </button>
            <button
              aria-label="Select dark theme"
              onClick={() => setTheme("dark")}
              className={`theme-preview dark-preview ${theme === "dark" ? "selected" : ""}`}
            >
              <span />
              <div>
                <i />
                <i />
                <i />
              </div>
              <strong>Dark</strong>
            </button>
          </div>
          <Button onClick={save}>Save appearance</Button>
        </Panel>
      </div>
      <Panel
        title="Local deployment & safeguards"
        description="BasketIQ is designed for a localhost, single-user academic environment"
      >
        <div className="verification-grid">
          <div>
            <ShieldCheck size={24} />
            <h3>Dataset isolation</h3>
            <p>
              Facts, dimensions, runs and reports remain scoped to their source
              dataset.
            </p>
          </div>
          <div>
            <CheckCircle2 size={24} />
            <h3>Reproducible research</h3>
            <p>
              Seeded generation, real WEKA output, downloadable ARFF and
              basket-level metric validation.
            </p>
          </div>
          <div>
            <Server size={24} />
            <h3>Bounded execution</h3>
            <p>
              Dedicated durable worker, safe subprocess arrays, timeouts and
              Java memory limits.
            </p>
          </div>
          <div>
            <Database size={24} />
            <h3>Public deployments</h3>
            <p>
              Add authentication, role-based authorization, TLS and per-user
              access controls before exposing services publicly.
            </p>
          </div>
        </div>
        <div className="settings-links">
          <Button asChild variant="outline">
            <a
              href="http://localhost:8000/docs"
              target="_blank"
              rel="noreferrer"
            >
              Interactive API reference
              <ExternalLink size={14} />
            </a>
          </Button>
          <Button asChild variant="outline">
            <a
              href="http://localhost:8000/openapi.json"
              target="_blank"
              rel="noreferrer"
            >
              OpenAPI schema
              <ExternalLink size={14} />
            </a>
          </Button>
        </div>
      </Panel>
    </>
  );
}

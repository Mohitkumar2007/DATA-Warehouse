import { useState, useEffect, Suspense } from "react";
import {
  NavLink,
  Outlet,
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  ShoppingBasket,
  LayoutDashboard,
  Database,
  Workflow,
  Network,
  FlaskConical,
  TableProperties,
  GitCompareArrows,
  ShoppingCart,
  Lightbulb,
  FileBarChart2,
  Settings,
  ChevronRight,
  Search,
  Sun,
  Moon,
  HelpCircle,
  ChevronDown,
  PanelLeftClose,
  Activity,
} from "lucide-react";
import { useWorkspace, useRuns } from "../hooks/useWorkspace";
import { Badge, Status, Skeleton } from "../components/shared";
import { Button } from "../components/ui/button";
import { Dialog } from "../components/ui/dialog";
import { shortDate } from "../utils/format";
const groups = [
  {
    name: "WORKSPACE",
    items: [
      ["/", "Overview", LayoutDashboard],
      ["/datasets", "Dataset Management", Database],
      ["/etl", "ETL Pipeline", Workflow],
      ["/warehouse", "Data Warehouse", TableProperties],
    ],
  },
  {
    name: "INTELLIGENCE",
    items: [
      ["/mining", "Market Basket Analysis", FlaskConical],
      ["/rules", "Association Rules", TableProperties],
      ["/network", "Product Network", Network],
      ["/comparison", "Algorithm Comparison", GitCompareArrows],
      ["/recommendations", "Product Recommendations", ShoppingCart],
      ["/strategy", "Retail Strategy", Lightbulb],
    ],
  },
  {
    name: "MANAGE",
    items: [
      ["/reports", "Reports", FileBarChart2],
      ["/settings", "Settings", Settings],
    ],
  },
];
export function AppLayout() {
  const { dataset, datasets, setDatasetId } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState("");
  const [activity, setActivity] = useState(false);
  const [dark, setDark] = useState(
    localStorage.getItem("basketiq-theme") === "dark",
  );
  const runs = useRuns();
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("basketiq-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    const update = () =>
      setDark(localStorage.getItem("basketiq-theme") === "dark");
    window.addEventListener("basketiq-theme-change", update);
    return () => window.removeEventListener("basketiq-theme-change", update);
  }, []);
  const title =
    (groups
      .flatMap((g) => g.items)
      .find((i) => i[0] === location.pathname)?.[1] as string) || "Workspace";
  return (
    <div className={`app ${collapsed ? "sidebar-collapsed" : ""}`}>
      <aside className="sidebar">
        <Link className="brand" to="/">
          <span className="brand-mark">
            <ShoppingBasket size={25} strokeWidth={1.8} />
          </span>
          <span>
            Basket<span className="brand-iq">IQ</span>
            <small>RETAIL INTELLIGENCE</small>
          </span>
        </Link>
        <button
          className="workspace-switch"
          onClick={() => navigate("/datasets")}
        >
          <span className="workspace-avatar">R</span>
          <span>
            Retail workspace<small>Academic project</small>
          </span>
          <ChevronDown size={14} />
        </button>
        <nav aria-label="Main navigation">
          {groups.map((group) => (
            <div className="nav-group" key={group.name}>
              <div className="nav-caption">{group.name}</div>
              {group.items.map(([path, label, Icon]) => {
                const NavIcon = Icon as typeof Database;
                return (
                  <NavLink
                    key={path as string}
                    to={path as string}
                    end={path === "/"}
                    title={label as string}
                    className={({ isActive }) =>
                      `nav-item ${isActive ? "active" : ""}`
                    }
                  >
                    <NavIcon size={18} strokeWidth={1.7} />
                    <span>{label as string}</span>
                    {path === "/mining" && (
                      <span className="nav-tag">WEKA</span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="engine-card">
            <span className="engine-symbol">W</span>
            <div>
              Powered by WEKA<small>Real algorithms. Real insights.</small>
            </div>
            <span className="status-dot" />
          </div>
          <div className="profile">
            <div className="profile-avatar">BI</div>
            <div>
              BasketIQ Research<small>DMDW · Mini project</small>
            </div>
            <Button
              variant="ghost"
              size="icon"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelLeftClose size={17} />
            </Button>
          </div>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <div className="breadcrumbs">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Toggle sidebar"
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelLeftClose size={17} />
            </Button>
            <span>Workspace</span>
            <ChevronRight size={13} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-right">
            <form
              className="global-search"
              onSubmit={(e) => {
                e.preventDefault();
                navigate(`/rules?search=${encodeURIComponent(search)}`);
              }}
            >
              <Search size={15} />
              <input
                aria-label="Search association rules"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search insights..."
              />
              <kbd>↵</kbd>
            </form>
            <Button
              variant="ghost"
              size="icon"
              title="View recent activity"
              aria-label="Recent activity"
              onClick={() => setActivity(true)}
            >
              <Activity size={18} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Toggle color theme"
              aria-label="Toggle color theme"
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </Button>
            <a
              className="help-link"
              href="http://localhost:8000/docs"
              target="_blank"
              rel="noreferrer"
              aria-label="API documentation"
            >
              <HelpCircle size={18} />
            </a>
            <span className="topbar-divider" />
            <div className="profile-avatar small">BI</div>
          </div>
        </header>
        <main>
          <div className="workspace-context">
            <div>
              <span className="live-dot" />
              RETAIL ANALYTICS PLATFORM{" "}
              <span className="context-divider">/</span>{" "}
              <span>Discover the story in every basket</span>
            </div>
            <div className="dataset-control">
              <Database size={13} />
              <select
                aria-label="Active dataset"
                value={dataset?.id || ""}
                onChange={(e) => setDatasetId(e.target.value)}
              >
                {!datasets.length && <option value="">No datasets</option>}
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              {dataset?.synthetic && <Badge tone="amber">Synthetic</Badge>}
            </div>
          </div>
          <Suspense fallback={<Skeleton />}>
            <Outlet
              key={`${location.pathname}${location.search}-${dataset?.id || "empty"}`}
            />
          </Suspense>
        </main>
        <footer>
          <span>
            BasketIQ <span className="muted">· Market basket intelligence</span>
          </span>
          <span>
            <span className="status-dot" /> PostgreSQL warehouse{" "}
            <span className="footer-dot">·</span> WEKA 3.8.6
          </span>
        </footer>
      </div>
      <Dialog
        open={activity}
        onOpenChange={setActivity}
        title="Recent mining activity"
        description="Persisted jobs from your selected dataset"
        drawer
      >
        {runs.data?.items.length ? (
          runs.data.items.map((r) => (
            <div key={r.id} className="activity-item">
              <div>
                <strong>
                  {r.algorithm === "apriori" ? "Apriori" : "FP-Growth"}
                </strong>
                <p>
                  {shortDate(r.created_at)} · {r.id.slice(0, 8)}
                </p>
              </div>
              <Status status={r.status} />
            </div>
          ))
        ) : (
          <p className="muted">No mining jobs yet.</p>
        )}
      </Dialog>
    </div>
  );
}

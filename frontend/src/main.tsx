import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { WorkspaceProvider } from "./hooks/useWorkspace";
import { AppLayout } from "./layouts/AppLayout";
import { Skeleton, Empty } from "./components/shared";
import "@xyflow/react/dist/style.css";
import "@fontsource-variable/inter";
import "./styles.css";
const Overview = lazy(() => import("./pages/OverviewPage"));
const Datasets = lazy(() => import("./pages/DatasetsPage"));
const ETL = lazy(() => import("./pages/ETLPage"));
const Warehouse = lazy(() => import("./pages/WarehousePage"));
const Mining = lazy(() => import("./pages/MiningPage"));
const Rules = lazy(() => import("./pages/RulesPage"));
const Network = lazy(() => import("./pages/NetworkPage"));
const Comparison = lazy(() => import("./pages/ComparisonPage"));
const Recommendations = lazy(() => import("./pages/RecommendationsPage"));
const Strategy = lazy(() => import("./pages/StrategyPage"));
const Reports = lazy(() => import("./pages/ReportsPage"));
const Settings = lazy(() => import("./pages/SettingsPage"));
const client = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15000, retry: 1, refetchOnWindowFocus: false },
  },
});
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <WorkspaceProvider>
          <Suspense fallback={<Skeleton />}>
            <Routes>
              <Route element={<AppLayout />}>
                {[
                  ["/", Overview],
                  ["/datasets", Datasets],
                  ["/etl", ETL],
                  ["/warehouse", Warehouse],
                  ["/mining", Mining],
                  ["/rules", Rules],
                  ["/network", Network],
                  ["/comparison", Comparison],
                  ["/recommendations", Recommendations],
                  ["/strategy", Strategy],
                  ["/reports", Reports],
                  ["/settings", Settings],
                ].map(([path, Component]) => {
                  const Page = Component as typeof Overview;
                  return (
                    <Route
                      key={path as string}
                      path={path as string}
                      element={<Page />}
                    />
                  );
                })}
                <Route
                  path="*"
                  element={
                    <Empty
                      title="Page not found"
                      description="Choose a page from the sidebar to continue."
                    />
                  }
                />
              </Route>
            </Routes>
          </Suspense>
        </WorkspaceProvider>
      </BrowserRouter>
      <Toaster position="bottom-right" richColors closeButton />
    </QueryClientProvider>
  </React.StrictMode>,
);

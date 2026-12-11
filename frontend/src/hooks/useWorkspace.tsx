import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../services/api";
import type { Dataset, Page, Product, Run } from "../types";
interface Workspace {
  datasets: Dataset[];
  dataset?: Dataset;
  datasetId: string;
  setDatasetId: (id: string) => void;
  datasetsLoading: boolean;
  datasetsError: unknown;
  refresh: () => void;
}
const Context = createContext<Workspace | null>(null);
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState(localStorage.getItem("basketiq-dataset") || "");
  const query = useQuery({
    queryKey: ["datasets"],
    queryFn: async () => (await api.get<Page<Dataset>>("/datasets")).data,
    refetchInterval: 5000,
  });
  const datasets = query.data?.items || [];
  const dataset =
    datasets.find((d) => d.id === id) ||
    datasets.find((d) => d.status === "ready") ||
    datasets[0];
  useEffect(() => {
    if (dataset) {
      setId(dataset.id);
      localStorage.setItem("basketiq-dataset", dataset.id);
    }
  }, [dataset?.id]);
  return (
    <Context.Provider
      value={{
        datasets,
        dataset,
        datasetId: dataset?.id || "",
        setDatasetId: setId,
        datasetsLoading: query.isLoading,
        datasetsError: query.error,
        refresh: () => {
          void query.refetch();
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useWorkspace() {
  const context = useContext(Context);
  if (!context) throw new Error("WorkspaceProvider missing");
  return context;
}
export function useApi<T = any>(
  key: string,
  path: string,
  params: Record<string, unknown> = {},
  enabled = true,
  poll = false,
) {
  const { datasetId } = useWorkspace();
  return useQuery<T>({
    queryKey: [key, datasetId, path, params],
    queryFn: async () =>
      (await api.get(path, { params: { dataset_id: datasetId, ...params } }))
        .data,
    enabled: !!datasetId && enabled,
    refetchInterval: poll ? 2500 : false,
  });
}
export const useProducts = () =>
  useApi<Page<Product>>(
    "products",
    "/analytics/products",
    { limit: 1000 },
    useWorkspace().dataset?.status === "ready",
  );
export const useRuns = () =>
  useApi<Page<Run>>("runs", "/mining/runs", {}, true, true);

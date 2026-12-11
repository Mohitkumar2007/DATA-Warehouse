import axios from "axios";
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api/v1",
  timeout: 120000,
});
export const errorMessage = (error: unknown) =>
  axios.isAxiosError(error)
    ? error.response?.data?.error?.message || error.message
    : String(error);
export function download(path: string, params: Record<string, unknown> = {}) {
  const query = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => [k, String(v)]),
  );
  window.open(
    `${api.defaults.baseURL}${path}?${query}`,
    "_blank",
    "noopener,noreferrer",
  );
}

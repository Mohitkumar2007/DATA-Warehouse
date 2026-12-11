export const number = (value: number | null | undefined, digits = 0) =>
  value == null
    ? "Not available"
    : new Intl.NumberFormat("en-IN", { maximumFractionDigits: digits }).format(
        value,
      );
export const compact = (value: number | null | undefined) =>
  value == null
    ? "N/A"
    : new Intl.NumberFormat("en", {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(value);
export const percent = (value: number | null | undefined, digits = 1) =>
  value == null ? "Not available" : `${(value * 100).toFixed(digits)}%`;
export const shortDate = (value: string) =>
  new Date(value).toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

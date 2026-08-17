import type { ValueFormat } from "./types.js";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const pct = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 1,
});

/** Format a raw query value for display. Non-numeric values pass through. */
export function formatValue(value: unknown, format: ValueFormat = "number"): string {
  if (value === null || value === undefined) return "–";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const n = typeof value === "bigint" ? Number(value) : value;
  if (typeof n !== "number" || Number.isNaN(n)) return String(value);
  switch (format) {
    case "currency_usd":
      return usd.format(n);
    case "percent":
      return pct.format(n);
    default:
      return num.format(n);
  }
}

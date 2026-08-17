import { formatValue } from "./format.js";
import type { Row, ValueFormat } from "./types.js";

export interface KpiCardSpec {
  title: string;
  /** Qualified metric key in the row, e.g. "orders.revenue". */
  metric: string;
  format?: ValueFormat;
  description?: string;
}

export interface KpiCardProps {
  spec: KpiCardSpec;
  /** Expects a single-row, ungrouped query result. */
  data: Row[];
}

export function KpiCard({ spec, data }: KpiCardProps) {
  const value = data[0]?.[spec.metric];
  return (
    <div className="yj-kpi" data-widget="kpi">
      <div className="yj-kpi-title">{spec.title}</div>
      <div className="yj-kpi-value">
        {formatValue(value, spec.format ?? "number")}
      </div>
      {spec.description ? (
        <div className="yj-kpi-desc">{spec.description}</div>
      ) : null}
    </div>
  );
}

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatValue } from "./format.js";
import type { Row, ValueFormat } from "./types.js";

/**
 * The ONLY file that imports recharts (MVP_PLAN risk table: chart lib stays
 * swappable behind this wrapper). Everything else — including generated
 * dashboards — renders charts exclusively through <Chart/>.
 */

export interface ChartSeriesSpec {
  /** Row key to plot, e.g. "orders.revenue". */
  key: string;
  label?: string;
  color?: string;
}

export interface ChartSpec {
  kind: "line" | "bar";
  title?: string;
  /** Row key for the x axis, e.g. "orders.order_month". */
  x: string;
  series: ChartSeriesSpec[];
  format?: ValueFormat;
  /** Fixed height in px (defaults to 280). Width is responsive. */
  height?: number;
}

export interface ChartProps {
  spec: ChartSpec;
  data: Row[];
}

const DEFAULT_COLORS = ["#4f6df5", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

const seriesColor = (explicit: string | undefined, i: number): string =>
  explicit ?? DEFAULT_COLORS[i % DEFAULT_COLORS.length]!;

function xLabel(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? "");
}

export function Chart({ spec, data }: ChartProps) {
  const rows = data.map((r) => ({ ...r, [spec.x]: xLabel(r[spec.x]) }));
  const ChartKind = spec.kind === "bar" ? BarChart : LineChart;
  return (
    <div className="yj-chart" data-widget={`chart-${spec.kind}`}>
      {spec.title ? <div className="yj-chart-title">{spec.title}</div> : null}
      <ResponsiveContainer width="100%" height={spec.height ?? 280}>
        <ChartKind data={rows}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey={spec.x} />
          <YAxis tickFormatter={(v: unknown) => formatValue(v, spec.format)} />
          <Tooltip formatter={(v: unknown) => formatValue(v, spec.format)} />
          {spec.series.map((s, i) =>
            spec.kind === "bar" ? (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label ?? s.key}
                fill={seriesColor(s.color, i)}
              />
            ) : (
              <Line
                key={s.key}
                dataKey={s.key}
                name={s.label ?? s.key}
                stroke={seriesColor(s.color, i)}
                dot={false}
              />
            ),
          )}
        </ChartKind>
      </ResponsiveContainer>
    </div>
  );
}

import { z } from "zod";
import { LineCounter, parseDocument, type Document } from "yaml";
import { metricFormatSchema, type SemanticLayer } from "./schema.js";

/** Dashboard spec (ADR-002): declarative widgets, derived queries. */

const identifier = z
  .string()
  .regex(/^[a-z][a-z0-9_]*$/, "must be snake_case starting with a letter");

const qualifiedName = z
  .string()
  .regex(
    /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/,
    "must be a qualified name like orders.revenue",
  );

const metaBag = z.record(z.string(), z.unknown());

export const GRID_COLUMNS = 12;

export const positionSchema = z
  .object({
    x: z.number().int().min(0).max(GRID_COLUMNS - 1),
    y: z.number().int().min(0),
    w: z.number().int().min(1).max(GRID_COLUMNS),
    h: z.number().int().min(1),
  })
  .strict()
  .refine((p) => p.x + p.w <= GRID_COLUMNS, {
    message: `widget exceeds the ${GRID_COLUMNS}-column grid (x + w too large)`,
    path: ["w"],
  });

const widgetBase = {
  title: z.string().min(1),
  position: positionSchema,
  meta: metaBag.optional(),
};

export const kpiWidgetSchema = z
  .object({
    type: z.literal("kpi"),
    metric: qualifiedName,
    format: metricFormatSchema.optional(),
    ...widgetBase,
  })
  .strict();

export const chartWidgetSchema = z
  .object({
    type: z.literal("chart"),
    kind: z.enum(["line", "bar"]),
    x: qualifiedName,
    metrics: z.array(qualifiedName).min(1),
    format: metricFormatSchema.optional(),
    ...widgetBase,
  })
  .strict();

export const tableWidgetSchema = z
  .object({
    type: z.literal("table"),
    dimensions: z.array(qualifiedName).min(1),
    metrics: z.array(qualifiedName).min(1),
    limit: z.number().int().min(1).optional(),
    ...widgetBase,
  })
  .strict();

export const widgetSchema = z.discriminatedUnion("type", [
  kpiWidgetSchema,
  chartWidgetSchema,
  tableWidgetSchema,
]);

export const dashboardSchema = z
  .object({
    version: z.literal(1),
    title: z.string().min(1),
    semantic_layer: z.string().min(1),
    widgets: z.record(identifier, widgetSchema),
    meta: metaBag.optional(),
  })
  .strict();

export type Position = z.infer<typeof positionSchema>;
export type KpiWidget = z.infer<typeof kpiWidgetSchema>;
export type ChartWidget = z.infer<typeof chartWidgetSchema>;
export type TableWidget = z.infer<typeof tableWidgetSchema>;
export type Widget = z.infer<typeof widgetSchema>;
export type Dashboard = z.infer<typeof dashboardSchema>;

export interface DashboardIssue {
  line?: number;
  column?: number;
  path: string;
  message: string;
}

export type DashboardLoadResult =
  | { ok: true; dashboard: Dashboard; doc: Document }
  | { ok: false; issues: DashboardIssue[] };

/** Parse and schema-validate a dashboard YAML source string. */
export function loadDashboard(source: string): DashboardLoadResult {
  const lineCounter = new LineCounter();
  const doc = parseDocument(source, { lineCounter, keepSourceTokens: true });

  if (doc.errors.length > 0) {
    return {
      ok: false,
      issues: doc.errors.map((e) => {
        const pos = e.pos[0] !== undefined ? lineCounter.linePos(e.pos[0]) : undefined;
        return {
          ...(pos ? { line: pos.line, column: pos.col } : {}),
          path: "",
          message: e.message,
        };
      }),
    };
  }

  const locate = (path: (string | number)[]): Pick<DashboardIssue, "line" | "column"> => {
    for (let depth = path.length; depth >= 0; depth--) {
      const node = depth === 0 ? doc.contents : doc.getIn(path.slice(0, depth), true);
      const range = (node as { range?: [number, number, number] } | null)?.range;
      if (range) {
        const pos = lineCounter.linePos(range[0]);
        return { line: pos.line, column: pos.col };
      }
    }
    return {};
  };

  const parsed = dashboardSchema.safeParse(doc.toJS());
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => ({
        ...locate(issue.path as (string | number)[]),
        path: issue.path.join("."),
        message: issue.message,
      })),
    };
  }
  return { ok: true, dashboard: parsed.data, doc };
}

/**
 * Cross-file validation (ADR-002 #4): every metric/dimension a widget
 * references must exist in the semantic layer.
 */
export function validateDashboardAgainstLayer(
  dashboard: Dashboard,
  layer: SemanticLayer,
): DashboardIssue[] {
  const issues: DashboardIssue[] = [];
  const check = (
    kind: "metric" | "dimension",
    qualified: string,
    path: (string | number)[],
  ) => {
    const [modelName = "", name = ""] = qualified.split(".");
    const model = layer.models[modelName];
    const found =
      model && (kind === "metric" ? model.metrics?.[name] : model.dimensions?.[name]);
    if (!found) {
      issues.push({
        path: path.join("."),
        message: `unknown ${kind} "${qualified}" — not defined in the semantic layer`,
      });
    }
  };

  for (const [name, widget] of Object.entries(dashboard.widgets)) {
    const base = ["widgets", name];
    if (widget.type === "kpi") check("metric", widget.metric, [...base, "metric"]);
    if (widget.type === "chart") {
      check("dimension", widget.x, [...base, "x"]);
      widget.metrics.forEach((m, i) => check("metric", m, [...base, "metrics", i]));
    }
    if (widget.type === "table") {
      widget.dimensions.forEach((d, i) => check("dimension", d, [...base, "dimensions", i]));
      widget.metrics.forEach((m, i) => check("metric", m, [...base, "metrics", i]));
    }
  }
  return issues;
}

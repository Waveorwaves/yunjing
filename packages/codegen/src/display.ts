import type {
  ChartWidget,
  Dashboard,
  KpiWidget,
  MetricFormat,
  SemanticLayer,
  TableWidget,
  Widget,
} from "@yunjing/core";

/**
 * Maps a dashboard widget to the @yunjing/ui component + spec that renders
 * it. Single source of truth shared by codegen (which serializes these specs
 * into JSX) and the studio live preview (which renders them directly) — so
 * preview and generated code can never drift apart.
 */

export const pascal = (s: string): string =>
  s.split(/[_\s]+/).map((w) => (w[0]?.toUpperCase() ?? "") + w.slice(1)).join("");

export const prettify = (qualified: string): string => {
  const last = qualified.split(".").at(-1) ?? qualified;
  const words = last.replaceAll("_", " ");
  return (words[0]?.toUpperCase() ?? "") + words.slice(1);
};

export function metricFormat(layer: SemanticLayer, qualified: string): MetricFormat {
  const [model = "", name = ""] = qualified.split(".");
  return layer.models[model]?.metrics?.[name]?.format ?? "number";
}

/** Derive the query request for a widget (ADR-002 #1). */
export function deriveQuery(widget: Widget): {
  metrics: string[];
  dimensions?: string[];
  limit?: number;
} {
  switch (widget.type) {
    case "kpi":
      return { metrics: [widget.metric] };
    case "chart":
      return { metrics: widget.metrics, dimensions: [widget.x] };
    case "table":
      return {
        metrics: widget.metrics,
        dimensions: widget.dimensions,
        ...(widget.limit !== undefined ? { limit: widget.limit } : {}),
      };
  }
}

export type WidgetDisplay =
  | { component: "KpiCard"; spec: { title: string; metric: string; format: MetricFormat } }
  | {
      component: "Chart";
      spec: {
        kind: "line" | "bar";
        title: string;
        x: string;
        series: { key: string; label: string }[];
        format: MetricFormat;
      };
    }
  | {
      component: "DataTable";
      spec: {
        title: string;
        columns: { key: string; label: string; format?: MetricFormat }[];
      };
    };

function kpiDisplay(layer: SemanticLayer, w: KpiWidget): WidgetDisplay {
  return {
    component: "KpiCard",
    spec: {
      title: w.title,
      metric: w.metric,
      format: w.format ?? metricFormat(layer, w.metric),
    },
  };
}

function chartDisplay(layer: SemanticLayer, w: ChartWidget): WidgetDisplay {
  return {
    component: "Chart",
    spec: {
      kind: w.kind,
      title: w.title,
      x: w.x,
      series: w.metrics.map((m) => ({ key: m, label: prettify(m) })),
      format: w.format ?? metricFormat(layer, w.metrics[0]!),
    },
  };
}

function tableDisplay(layer: SemanticLayer, w: TableWidget): WidgetDisplay {
  return {
    component: "DataTable",
    spec: {
      title: w.title,
      columns: [
        ...w.dimensions.map((d) => ({ key: d, label: prettify(d) })),
        ...w.metrics.map((m) => ({
          key: m,
          label: prettify(m),
          format: metricFormat(layer, m),
        })),
      ],
    },
  };
}

export function widgetDisplay(layer: SemanticLayer, widget: Widget): WidgetDisplay {
  switch (widget.type) {
    case "kpi":
      return kpiDisplay(layer, widget);
    case "chart":
      return chartDisplay(layer, widget);
    case "table":
      return tableDisplay(layer, widget);
  }
}

/** Display mapping for every widget in a dashboard, keyed by widget name. */
export function dashboardDisplays(
  layer: SemanticLayer,
  dashboard: Dashboard,
): Record<string, WidgetDisplay> {
  return Object.fromEntries(
    Object.entries(dashboard.widgets).map(([name, w]) => [name, widgetDisplay(layer, w)]),
  );
}

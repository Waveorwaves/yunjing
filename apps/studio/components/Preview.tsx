"use client";

import { useEffect, useMemo, useState } from "react";
import type { Dashboard, SemanticLayer, Widget } from "@yunjing/core";
import {
  deriveQuery,
  widgetDisplay,
  type WidgetDisplay,
} from "@yunjing/codegen";
import { Chart, DataTable, KpiCard, type Row } from "@yunjing/ui";

/**
 * Live preview: renders the dashboard spec with the SAME @yunjing/ui
 * components and the SAME display/query mapping (@yunjing/codegen) that
 * generated code uses — what you preview is what you export.
 */

interface QueryState {
  loading: boolean;
  error: string | null;
  data: Row[];
}

function useWidgetData(widget: Widget): QueryState {
  // Key the fetch on the derived query itself: layout/title edits re-render
  // without refetching; only changes that alter the query hit the server.
  const requestJson = useMemo(() => JSON.stringify(deriveQuery(widget)), [widget]);
  const [state, setState] = useState<QueryState>({
    loading: true,
    error: null,
    data: [],
  });

  useEffect(() => {
    let cancelled = false;
    setState({ loading: true, error: null, data: [] });
    fetch("/api/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: requestJson,
    })
      .then(async (res) => {
        const body = (await res.json()) as { rows?: Row[]; error?: string };
        if (cancelled) return;
        if (!res.ok || body.error) {
          setState({ loading: false, error: body.error ?? res.statusText, data: [] });
        } else {
          setState({ loading: false, error: null, data: body.rows ?? [] });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setState({ loading: false, error: String(err), data: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [requestJson]);

  return state;
}

function WidgetBody({ display, data }: { display: WidgetDisplay; data: Row[] }) {
  switch (display.component) {
    case "KpiCard":
      return <KpiCard spec={display.spec} data={data} />;
    case "Chart":
      return <Chart spec={display.spec} data={data} />;
    case "DataTable":
      return <DataTable spec={display.spec} data={data} />;
  }
}

export function WidgetView({ layer, widget }: { layer: SemanticLayer; widget: Widget }) {
  const { loading, error, data } = useWidgetData(widget);
  if (loading) return <div className="yj-loading">Loading…</div>;
  if (error) return <div className="yj-error">{error}</div>;
  return <WidgetBody display={widgetDisplay(layer, widget)} data={data} />;
}

export function Preview({
  layer,
  dashboard,
}: {
  layer: SemanticLayer;
  dashboard: Dashboard;
}) {
  return (
    <>
      <h2 className="dash-title">{dashboard.title}</h2>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(12, 1fr)",
          gridAutoRows: "80px",
          gap: 12,
        }}
      >
        {Object.entries(dashboard.widgets).map(([name, widget]) => {
          const { x, y, w, h } = widget.position;
          return (
            <div
              key={name}
              style={{
                gridColumn: `${x + 1} / span ${w}`,
                gridRow: `${y + 1} / span ${h}`,
              }}
            >
              <WidgetView layer={layer} widget={widget} />
            </div>
          );
        })}
      </div>
    </>
  );
}

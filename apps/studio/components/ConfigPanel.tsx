"use client";

import {
  metricFormatSchema,
  type DimensionType,
  type SemanticLayer,
  type Widget,
} from "@yunjing/core";

/**
 * Widget config panel (the GUI side of bidirectionality, MVP_PLAN M5).
 * Every control is populated from the loaded semantic layer — you pick from
 * verified metrics/dimensions, never type raw names — and every change is
 * written back into the dashboard YAML upstream.
 */

export interface DimOption {
  name: string;
  type: DimensionType;
}

export function metricOptions(layer: SemanticLayer): string[] {
  return Object.entries(layer.models).flatMap(([model, m]) =>
    Object.keys(m.metrics ?? {}).map((k) => `${model}.${k}`),
  );
}

export function dimensionOptions(layer: SemanticLayer): DimOption[] {
  return Object.entries(layer.models).flatMap(([model, m]) =>
    Object.entries(m.dimensions ?? {}).map(([k, d]) => ({
      name: `${model}.${k}`,
      type: d.type,
    })),
  );
}

const toggleIn = (list: string[], value: string) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

export function ConfigPanel({
  name,
  widget,
  layer,
  onEdit,
  onReplace,
  onDelete,
  onClose,
}: {
  name: string;
  widget: Widget;
  layer: SemanticLayer;
  /** Patch individual YAML keys on this widget; `undefined` deletes a key. */
  onEdit: (updates: Record<string, unknown>) => void;
  /** Replace the whole widget node (used when the type changes shape). */
  onReplace: (widget: Record<string, unknown>) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const metrics = metricOptions(layer);
  const dims = dimensionOptions(layer);
  // Time dimensions first — they're the usual chart x-axis.
  const xDims = [...dims].sort(
    (a, b) => (a.type === "time" ? 0 : 1) - (b.type === "time" ? 0 : 1),
  );

  const convert = (t: string) => {
    if (t === widget.type) return;
    const base: Record<string, unknown> = {
      type: t,
      title: widget.title,
      position: widget.position,
      ...(widget.meta ? { meta: widget.meta } : {}),
    };
    const carried =
      widget.type === "kpi" ? widget.metric : widget.metrics[0];
    const metric = carried ?? metrics[0];
    if (!metric) return;
    if (t === "kpi") {
      onReplace({ ...base, metric });
    } else if (t === "chart") {
      const x =
        (widget.type === "table"
          ? xDims.find((d) => widget.dimensions.includes(d.name))
          : undefined) ?? xDims[0];
      if (!x) return;
      onReplace({
        ...base,
        kind: "line",
        x: x.name,
        metrics: widget.type === "table" ? widget.metrics : [metric],
      });
    } else {
      const dim =
        (widget.type === "chart"
          ? dims.find((d) => d.name === widget.x)
          : undefined) ?? dims[0];
      if (!dim) return;
      onReplace({
        ...base,
        dimensions: [dim.name],
        metrics: widget.type === "chart" ? widget.metrics : [metric],
      });
    }
  };

  const metricChecklist = (selected: string[]) => (
    <div className="config-checks">
      {metrics.map((m) => (
        <label key={m} className="config-check">
          <input
            type="checkbox"
            checked={selected.includes(m)}
            disabled={selected.length === 1 && selected.includes(m)}
            onChange={() => onEdit({ metrics: toggleIn(selected, m) })}
          />
          <code>{m}</code>
        </label>
      ))}
    </div>
  );

  const formatSelect = (current: string | undefined) => (
    <label className="config-field">
      <span>Format</span>
      <select
        value={current ?? ""}
        onChange={(e) => onEdit({ format: e.target.value || undefined })}
      >
        <option value="">auto (from metric)</option>
        {metricFormatSchema.options.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <aside className="config-panel">
      <div className="config-head">
        <code>{name}</code>
        <button className="config-close" onClick={onClose} title="Close">
          ×
        </button>
      </div>

      <label className="config-field">
        <span>Title</span>
        <input
          value={widget.title}
          onChange={(e) => onEdit({ title: e.target.value })}
        />
      </label>

      <label className="config-field">
        <span>Type</span>
        <select value={widget.type} onChange={(e) => convert(e.target.value)}>
          <option value="kpi">KPI card</option>
          <option value="chart" disabled={dims.length === 0}>
            Chart
          </option>
          <option value="table" disabled={dims.length === 0}>
            Table
          </option>
        </select>
      </label>

      {widget.type === "kpi" && (
        <>
          <label className="config-field">
            <span>Metric</span>
            <select
              value={widget.metric}
              onChange={(e) => onEdit({ metric: e.target.value })}
            >
              {metrics.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          {formatSelect(widget.format)}
        </>
      )}

      {widget.type === "chart" && (
        <>
          <label className="config-field">
            <span>Kind</span>
            <select
              value={widget.kind}
              onChange={(e) => onEdit({ kind: e.target.value })}
            >
              <option value="line">line</option>
              <option value="bar">bar</option>
            </select>
          </label>
          <label className="config-field">
            <span>X axis</span>
            <select value={widget.x} onChange={(e) => onEdit({ x: e.target.value })}>
              {xDims.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                  {d.type === "time" ? " ⏱" : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="config-field">
            <span>Metrics</span>
            {metricChecklist(widget.metrics)}
          </div>
          {formatSelect(widget.format)}
        </>
      )}

      {widget.type === "table" && (
        <>
          <div className="config-field">
            <span>Dimensions</span>
            <div className="config-checks">
              {dims.map((d) => (
                <label key={d.name} className="config-check">
                  <input
                    type="checkbox"
                    checked={widget.dimensions.includes(d.name)}
                    disabled={
                      widget.dimensions.length === 1 &&
                      widget.dimensions.includes(d.name)
                    }
                    onChange={() =>
                      onEdit({ dimensions: toggleIn(widget.dimensions, d.name) })
                    }
                  />
                  <code>{d.name}</code>
                </label>
              ))}
            </div>
          </div>
          <div className="config-field">
            <span>Metrics</span>
            {metricChecklist(widget.metrics)}
          </div>
          <label className="config-field">
            <span>Row limit</span>
            <input
              type="number"
              min={1}
              value={widget.limit ?? ""}
              placeholder="all rows"
              onChange={(e) => {
                const n = parseInt(e.target.value, 10);
                onEdit({ limit: Number.isNaN(n) ? undefined : n });
              }}
            />
          </label>
        </>
      )}

      <button className="config-delete" onClick={onDelete}>
        Delete widget
      </button>
    </aside>
  );
}

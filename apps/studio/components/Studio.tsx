"use client";

import { useMemo, useState } from "react";
import { parseDocument } from "yaml";
import {
  loadDashboard,
  loadSemanticLayer,
  validateDashboardAgainstLayer,
  type Dashboard,
  type Position,
  type SemanticLayer,
} from "@yunjing/core";
import { ConfigPanel, dimensionOptions, metricOptions } from "./ConfigPanel";
import { ConnectBar } from "./ConnectBar";
import { GridCanvas } from "./GridCanvas";
import { SpecEditor, type EditorIssue } from "./SpecEditor";

type Tab = "semantic" | "dashboard";

interface Parsed {
  layer: SemanticLayer | null;
  dashboard: Dashboard | null;
  semanticIssues: EditorIssue[];
  dashboardIssues: EditorIssue[];
}

/** Client-side validation on every keystroke — same loaders as the server. */
function parse(semanticText: string, dashboardText: string): Parsed {
  const layerResult = loadSemanticLayer(semanticText);
  const dashResult = loadDashboard(dashboardText);
  const layer = layerResult.ok ? layerResult.layer : null;
  const dashboard = dashResult.ok ? dashResult.dashboard : null;
  const cross =
    layer && dashboard ? validateDashboardAgainstLayer(dashboard, layer) : [];
  return {
    layer,
    dashboard,
    semanticIssues: layerResult.ok ? [] : layerResult.issues,
    dashboardIssues: [...(dashResult.ok ? [] : dashResult.issues), ...cross],
  };
}

/**
 * GUI edits write back through the YAML Document API (ADR-001 hardening #2):
 * comments and formatting survive, so a drag produces a minimal clean diff.
 */
function setPositionInYaml(source: string, widget: string, pos: Position): string {
  const doc = parseDocument(source);
  for (const key of ["x", "y", "w", "h"] as const) {
    doc.setIn(["widgets", widget, "position", key], pos[key]);
  }
  return String(doc);
}

function widgetLine(source: string, widget: string): number | undefined {
  const index = source.split("\n").findIndex((l) => l.trimEnd() === `  ${widget}:`);
  return index === -1 ? undefined : index + 1;
}

export type NewWidgetKind = "kpi" | "line" | "bar" | "table";

/** Insert a widget of the picked kind below the current layout (Document API). */
function addWidgetToYaml(
  source: string,
  layer: SemanticLayer,
  kind: NewWidgetKind,
): { text: string; name: string } | null {
  const doc = parseDocument(source);
  const parsed = doc.toJS() as { widgets?: Record<string, { position?: Position }> };
  const existing = new Set(Object.keys(parsed.widgets ?? {}));
  let name = "new_widget";
  for (let i = 2; existing.has(name); i++) name = `new_widget_${i}`;
  const metric = metricOptions(layer)[0];
  if (!metric) return null;
  const dims = dimensionOptions(layer);
  const nextY = Math.max(
    0,
    ...Object.values(parsed.widgets ?? {}).map(
      (w) => (w.position?.y ?? 0) + (w.position?.h ?? 0),
    ),
  );
  let widget: Record<string, unknown>;
  if (kind === "kpi") {
    widget = {
      type: "kpi",
      title: "New KPI",
      position: { x: 0, y: nextY, w: 3, h: 2 },
      metric,
    };
  } else if (kind === "table") {
    const dim = dims[0];
    if (!dim) return null;
    widget = {
      type: "table",
      title: "New table",
      position: { x: 0, y: nextY, w: 6, h: 4 },
      dimensions: [dim.name],
      metrics: [metric],
    };
  } else {
    const x = dims.find((d) => d.type === "time") ?? dims[0];
    if (!x) return null;
    widget = {
      type: "chart",
      kind,
      title: kind === "line" ? "New line chart" : "New bar chart",
      position: { x: 0, y: nextY, w: 6, h: 4 },
      x: x.name,
      metrics: [metric],
    };
  }
  doc.setIn(["widgets", name], widget);
  return { text: String(doc), name };
}

/** Patch individual keys on a widget; `undefined` values delete the key. */
function editWidgetInYaml(
  source: string,
  widget: string,
  updates: Record<string, unknown>,
): string {
  const doc = parseDocument(source);
  for (const [key, value] of Object.entries(updates)) {
    if (value === undefined) doc.deleteIn(["widgets", widget, key]);
    else doc.setIn(["widgets", widget, key], value);
  }
  return String(doc);
}

/** Replace a widget node wholesale (used when its type changes shape). */
function replaceWidgetInYaml(
  source: string,
  widget: string,
  value: Record<string, unknown>,
): string {
  const doc = parseDocument(source);
  doc.setIn(["widgets", widget], value);
  return String(doc);
}

/** Remove a widget from the dashboard YAML (Document API, comment-safe). */
function removeWidgetFromYaml(source: string, widget: string): string {
  const doc = parseDocument(source);
  doc.deleteIn(["widgets", widget]);
  return String(doc);
}

const PICKER_OPTIONS: { kind: NewWidgetKind; label: string; blurb: string }[] = [
  { kind: "kpi", label: "KPI card", blurb: "One headline number" },
  { kind: "line", label: "Line chart", blurb: "Metrics over time" },
  { kind: "bar", label: "Bar chart", blurb: "Metrics by category" },
  { kind: "table", label: "Table", blurb: "Dimensions × metrics" },
];

function WidgetPicker({
  onPick,
  onClose,
}: {
  onPick: (kind: NewWidgetKind) => void;
  onClose: () => void;
}) {
  return (
    <div className="picker" role="menu">
      {PICKER_OPTIONS.map((o) => (
        <button key={o.kind} className="picker-option" onClick={() => onPick(o.kind)}>
          <strong>{o.label}</strong>
          <span>{o.blurb}</span>
        </button>
      ))}
      <button className="picker-cancel" onClick={onClose}>
        cancel
      </button>
    </div>
  );
}

export function Studio({
  initialSemantic,
  initialDashboard,
}: {
  initialSemantic: string;
  initialDashboard: string;
}) {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [texts, setTexts] = useState({
    semantic: initialSemantic,
    dashboard: initialDashboard,
  });
  const [saved, setSaved] = useState(texts);
  const [status, setStatus] = useState<string>("");
  const [selected, setSelected] = useState<string | null>(null);
  const [revealLine, setRevealLine] = useState<number | undefined>(undefined);
  const [codeOpen, setCodeOpen] = useState(true);
  const [previewMode, setPreviewMode] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [showPicker, setShowPicker] = useState(false);

  const parsed = useMemo(() => parse(texts.semantic, texts.dashboard), [texts]);
  const savedParsed = useMemo(() => parse(saved.semantic, saved.dashboard), [saved]);

  // Live WYSIWYG: render current editor state when valid, else last-good.
  const layer = parsed.layer ?? savedParsed.layer;
  const dashboard = parsed.dashboard ?? savedParsed.dashboard;

  const issues = tab === "semantic" ? parsed.semanticIssues : parsed.dashboardIssues;
  const dirty =
    texts.semantic !== saved.semantic || texts.dashboard !== saved.dashboard;

  const save = async () => {
    for (const file of ["semantic", "dashboard"] as const) {
      if (texts[file] === saved[file]) continue;
      const fileIssues =
        file === "semantic" ? parsed.semanticIssues : parsed.dashboardIssues;
      if (fileIssues.length > 0) {
        setStatus(`fix ${fileIssues.length} error(s) before saving`);
        return;
      }
      const res = await fetch("/api/specs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file, content: texts[file] }),
      });
      if (!res.ok) {
        const body = (await res.json()) as { issues?: EditorIssue[]; error?: string };
        setStatus(body.issues?.[0]?.message ?? body.error ?? "save failed");
        return;
      }
      setSaved((s) => ({ ...s, [file]: texts[file] }));
    }
    setStatus("saved");
  };

  const pickWidget = (kind: NewWidgetKind) => {
    setShowPicker(false);
    if (!layer) return;
    const added = addWidgetToYaml(texts.dashboard, layer, kind);
    if (!added) {
      setStatus("the semantic layer needs at least one metric/dimension first");
      return;
    }
    setTexts((t) => ({ ...t, dashboard: added.text }));
    setTab("dashboard");
    setSelected(added.name);
    setConfigOpen(true);
    setRevealLine(widgetLine(added.text, added.name));
    setStatus("widget added — pick its metric in the panel");
  };

  const editSelected = (updates: Record<string, unknown>) => {
    if (!selected) return;
    setTexts((t) => ({
      ...t,
      dashboard: editWidgetInYaml(t.dashboard, selected, updates),
    }));
    setStatus("");
  };

  const replaceSelected = (value: Record<string, unknown>) => {
    if (!selected) return;
    setTexts((t) => ({
      ...t,
      dashboard: replaceWidgetInYaml(t.dashboard, selected, value),
    }));
    setStatus("");
  };

  const deleteSelected = () => {
    if (!selected) return;
    setTexts((t) => ({ ...t, dashboard: removeWidgetFromYaml(t.dashboard, selected) }));
    setSelected(null);
    setConfigOpen(false);
    setStatus("widget removed");
  };

  const exportCode = async () => {
    if (dirty) {
      setStatus("save before exporting");
      return;
    }
    const targetDir = window.prompt(
      "Export directory (relative to examples/demo, or absolute):",
      "generated",
    );
    if (targetDir === null) return;
    const res = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetDir }),
    });
    const body = (await res.json()) as { dir?: string; files?: string[]; error?: string };
    setStatus(
      res.ok && body.dir
        ? `exported ${body.files?.join(", ")} → ${body.dir}`
        : (body.error ?? "export failed"),
    );
  };

  const selectWidget = (name: string) => {
    setSelected(name);
    setTab("dashboard");
    setRevealLine(widgetLine(texts.dashboard, name));
  };

  const movedWidget = (name: string, pos: Position) => {
    setTexts((t) => ({ ...t, dashboard: setPositionInYaml(t.dashboard, name, pos) }));
    setStatus("");
    setSelected(name);
    setRevealLine(widgetLine(texts.dashboard, name));
  };

  const anyIssues =
    parsed.semanticIssues.length + parsed.dashboardIssues.length > 0;
  const selectedWidget =
    selected && dashboard ? dashboard.widgets[selected] : undefined;
  const panelOpen =
    configOpen && !previewMode && !!selected && !!selectedWidget && !!layer;

  return (
    <div className={`studio-split${codeOpen ? "" : " code-hidden"}`}>
      {codeOpen && (
        <section className="studio-editor">
          <div className="editor-bar">
            <div className="tabs">
              <button
                className={tab === "semantic" ? "tab active" : "tab"}
                onClick={() => setTab("semantic")}
              >
                semantic.yunjing.yaml
              </button>
              <button
                className={tab === "dashboard" ? "tab active" : "tab"}
                onClick={() => setTab("dashboard")}
              >
                overview.dashboard.yaml
              </button>
            </div>
            <span className="status">
              {issues.length > 0 ? `${issues.length} error(s)` : ""}
            </span>
          </div>
          <div className="editor-pane">
            <SpecEditor
              value={texts[tab]}
              issues={issues}
              revealLine={tab === "dashboard" ? revealLine : undefined}
              onChange={(v) => {
                setTexts((t) => ({ ...t, [tab]: v }));
                setStatus("");
              }}
              onSave={save}
            />
          </div>
        </section>
      )}
      <section className="studio-preview">
        <div className="canvas-bar">
          <button
            className="ghost"
            onClick={() => setCodeOpen((o) => !o)}
            title={codeOpen ? "Hide the code panel" : "Show the code panel"}
          >
            {codeOpen ? "⟨ Hide code" : "Code ⟩"}
          </button>
          <span className="status">
            {anyIssues
              ? `${parsed.semanticIssues.length + parsed.dashboardIssues.length} error(s)`
              : status}
          </span>
          <div className="spacer" />
          {!previewMode && (
            <>
              <button
                className="ghost"
                onClick={() => setShowPicker((s) => !s)}
                disabled={!layer}
              >
                + Widget
              </button>
              <button
                className="save"
                onClick={save}
                disabled={!dirty || anyIssues}
              >
                Save{dirty ? " •" : ""}
              </button>
              <button className="save export" onClick={exportCode} disabled={dirty}>
                Export
              </button>
            </>
          )}
          <button
            className="ghost"
            onClick={() => {
              setPreviewMode((p) => !p);
              setShowPicker(false);
            }}
            title={
              previewMode
                ? "Back to editing"
                : "See the dashboard exactly as exported — no editing affordances"
            }
          >
            {previewMode ? "✎ Edit" : "◉ Preview"}
          </button>
        </div>
        {showPicker && !previewMode && (
          <WidgetPicker onPick={pickWidget} onClose={() => setShowPicker(false)} />
        )}
        {!previewMode && <ConnectBar />}
        {layer && dashboard ? (
          <div className="canvas-row">
            <div className="canvas-main">
              <h2 className="dash-title">{dashboard.title}</h2>
              <GridCanvas
                layer={layer}
                dashboard={dashboard}
                selected={selected}
                editable={!previewMode}
                onSelect={selectWidget}
                onConfigure={(name) => {
                  setSelected(name);
                  setConfigOpen(true);
                }}
                onPositionChange={movedWidget}
              />
            </div>
            {panelOpen && selected && selectedWidget && layer && (
              <ConfigPanel
                name={selected}
                widget={selectedWidget}
                layer={layer}
                onEdit={editSelected}
                onReplace={replaceSelected}
                onDelete={deleteSelected}
                onClose={() => setConfigOpen(false)}
              />
            )}
          </div>
        ) : (
          <div className="yj-error">specs failed to parse</div>
        )}
      </section>
    </div>
  );
}

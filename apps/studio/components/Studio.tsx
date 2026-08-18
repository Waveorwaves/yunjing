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

/** Append a KPI widget template below the current layout (Document API). */
function addWidgetToYaml(source: string, layer: SemanticLayer): string {
  const doc = parseDocument(source);
  const parsed = doc.toJS() as { widgets?: Record<string, { position?: Position }> };
  const existing = new Set(Object.keys(parsed.widgets ?? {}));
  let name = "new_widget";
  for (let i = 2; existing.has(name); i++) name = `new_widget_${i}`;
  const [modelName, model] = Object.entries(layer.models).find(
    ([, m]) => Object.keys(m.metrics ?? {}).length > 0,
  ) ?? [null, null];
  const firstMetric = model?.metrics ? Object.keys(model.metrics)[0] : undefined;
  if (!modelName || !firstMetric) return source;
  const nextY = Math.max(
    0,
    ...Object.values(parsed.widgets ?? {}).map(
      (w) => (w.position?.y ?? 0) + (w.position?.h ?? 0),
    ),
  );
  doc.setIn(["widgets", name], {
    type: "kpi",
    title: "New widget",
    position: { x: 0, y: nextY, w: 3, h: 2 },
    metric: `${modelName}.${firstMetric}`,
  });
  return String(doc);
}

/** Remove a widget from the dashboard YAML (Document API, comment-safe). */
function removeWidgetFromYaml(source: string, widget: string): string {
  const doc = parseDocument(source);
  doc.deleteIn(["widgets", widget]);
  return String(doc);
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

  const addWidget = () => {
    if (!layer) return;
    const next = addWidgetToYaml(texts.dashboard, layer);
    setTexts((t) => ({ ...t, dashboard: next }));
    setTab("dashboard");
    setStatus("widget added — edit its metric/title in the YAML");
  };

  const deleteSelected = () => {
    if (!selected) return;
    setTexts((t) => ({ ...t, dashboard: removeWidgetFromYaml(t.dashboard, selected) }));
    setSelected(null);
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

  return (
    <div className="studio-split">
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
          <div className="editor-actions">
            <span className="status">
              {issues.length > 0 ? `${issues.length} error(s)` : status}
            </span>
            <button className="save" onClick={addWidget} disabled={!layer}>
              + Widget
            </button>
            <button className="save" onClick={deleteSelected} disabled={!selected}>
              Delete
            </button>
            <button className="save" onClick={save} disabled={!dirty || issues.length > 0}>
              Save{dirty ? " •" : ""}
            </button>
            <button className="save export" onClick={exportCode} disabled={dirty}>
              Export
            </button>
          </div>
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
      <section className="studio-preview">
        <ConnectBar />
        {layer && dashboard ? (
          <>
            <h2 className="dash-title">{dashboard.title}</h2>
            <GridCanvas
              layer={layer}
              dashboard={dashboard}
              selected={selected}
              onSelect={selectWidget}
              onPositionChange={movedWidget}
            />
          </>
        ) : (
          <div className="yj-error">specs failed to parse</div>
        )}
      </section>
    </div>
  );
}

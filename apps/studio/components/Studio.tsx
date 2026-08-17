"use client";

import { useMemo, useState } from "react";
import {
  loadDashboard,
  loadSemanticLayer,
  validateDashboardAgainstLayer,
  type Dashboard,
  type SemanticLayer,
} from "@yunjing/core";
import { Preview } from "./Preview";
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
  // Preview reflects the last SAVED state (queries run against saved files).
  const [saved, setSaved] = useState(texts);
  const [status, setStatus] = useState<string>("");

  const parsed = useMemo(() => parse(texts.semantic, texts.dashboard), [texts]);
  const savedParsed = useMemo(() => parse(saved.semantic, saved.dashboard), [saved]);

  const issues = tab === "semantic" ? parsed.semanticIssues : parsed.dashboardIssues;
  const dirty = texts[tab] !== saved[tab];

  const save = async () => {
    if (issues.length > 0) {
      setStatus(`fix ${issues.length} error(s) before saving`);
      return;
    }
    const res = await fetch("/api/specs", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ file: tab, content: texts[tab] }),
    });
    if (res.ok) {
      setSaved((s) => ({ ...s, [tab]: texts[tab] }));
      setStatus("saved");
    } else {
      const body = (await res.json()) as { issues?: EditorIssue[]; error?: string };
      setStatus(body.issues?.[0]?.message ?? body.error ?? "save failed");
    }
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
            <button className="save" onClick={save} disabled={!dirty || issues.length > 0}>
              Save{dirty ? " •" : ""}
            </button>
          </div>
        </div>
        <div className="editor-pane">
          <SpecEditor
            value={texts[tab]}
            issues={issues}
            onChange={(v) => {
              setTexts((t) => ({ ...t, [tab]: v }));
              setStatus("");
            }}
            onSave={save}
          />
        </div>
      </section>
      <section className="studio-preview">
        {savedParsed.layer && savedParsed.dashboard ? (
          <Preview layer={savedParsed.layer} dashboard={savedParsed.dashboard} />
        ) : (
          <div className="yj-error">saved specs failed to parse</div>
        )}
      </section>
    </div>
  );
}

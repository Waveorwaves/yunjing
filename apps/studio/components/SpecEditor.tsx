"use client";

import { useEffect, useRef } from "react";
import Editor, { type Monaco } from "@monaco-editor/react";
import type { editor as MonacoEditor } from "monaco-editor";

export interface EditorIssue {
  line?: number;
  column?: number;
  path: string;
  message: string;
}

/**
 * Monaco YAML pane. Validation is done by the parent (client-side via
 * @yunjing/core loaders) and passed in as line-anchored issues, rendered as
 * markers — the same errors the CLI and server report, on the same lines.
 */
export function SpecEditor({
  value,
  issues,
  revealLine,
  onChange,
  onSave,
}: {
  value: string;
  issues: EditorIssue[];
  /** Scroll to and highlight this 1-based line (e.g. selected widget). */
  revealLine?: number | undefined;
  onChange: (value: string) => void;
  onSave: () => void;
}) {
  const monacoRef = useRef<Monaco | null>(null);
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  useEffect(() => {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (!monaco || !model) return;
    monaco.editor.setModelMarkers(
      model,
      "yunjing",
      issues.map((i) => ({
        severity: monaco.MarkerSeverity.Error,
        message: i.path ? `${i.path}: ${i.message}` : i.message,
        startLineNumber: i.line ?? 1,
        startColumn: i.column ?? 1,
        endLineNumber: i.line ?? 1,
        endColumn: (i.column ?? 1) + 1,
      })),
    );
  }, [issues]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || revealLine === undefined) return;
    editor.revealLineInCenterIfOutsideViewport(revealLine);
    editor.setPosition({ lineNumber: revealLine, column: 1 });
  }, [revealLine]);

  return (
    <Editor
      height="100%"
      language="yaml"
      value={value}
      onChange={(v) => onChange(v ?? "")}
      onMount={(editor, monaco) => {
        editorRef.current = editor;
        monacoRef.current = monaco;
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () =>
          onSaveRef.current(),
        );
      }}
      options={{
        minimap: { enabled: false },
        fontSize: 13,
        scrollBeyondLastLine: false,
        tabSize: 2,
      }}
    />
  );
}

import { LineCounter, parseDocument, type Document } from "yaml";
import { semanticLayerSchema, type SemanticLayer } from "./schema.js";
import { validateRefs } from "./refs.js";

export interface LoadIssue {
  /** 1-based line/column in the source YAML, when resolvable. */
  line?: number;
  column?: number;
  /** Object path into the document, e.g. "models.orders.metrics.revenue.sql". */
  path: string;
  message: string;
}

export type LoadResult =
  | { ok: true; layer: SemanticLayer; doc: Document }
  | { ok: false; issues: LoadIssue[] };

/**
 * Parse and validate a semantic layer YAML source string.
 *
 * On success, returns both the typed object (for the compiler) and the YAML
 * Document (for comment-preserving programmatic edits — the studio must
 * always mutate the Document, never re-serialize the object; see ADR-001).
 */
export function loadSemanticLayer(source: string): LoadResult {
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

  const locate = (path: (string | number)[]): Pick<LoadIssue, "line" | "column"> => {
    // Walk to the deepest node that exists so errors on missing keys still
    // point at the nearest parent.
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

  const parsed = semanticLayerSchema.safeParse(doc.toJS());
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

  const refErrors = validateRefs(parsed.data);
  if (refErrors.length > 0) {
    return {
      ok: false,
      issues: refErrors.map((e) => ({
        ...locate(e.path),
        path: e.path.join("."),
        message: e.message,
      })),
    };
  }

  return { ok: true, layer: parsed.data, doc };
}

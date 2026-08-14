import type { SemanticLayer } from "./schema.js";

/** A `${model.column}` reference found inside a SQL expression. */
export interface ColumnRef {
  model: string;
  column: string;
  /** The full matched token, e.g. "${orders.amount_cents}". */
  raw: string;
}

const REF_PATTERN = /\$\{([a-z][a-z0-9_]*)\.([a-z_][a-z0-9_]*)\}/g;
const MALFORMED_PATTERN = /\$\{(?![a-z][a-z0-9_]*\.[a-z_][a-z0-9_]*\})[^}]*\}?/g;

/** Extract all well-formed `${model.column}` references from a SQL string. */
export function extractRefs(sql: string): ColumnRef[] {
  return [...sql.matchAll(REF_PATTERN)].map((m) => ({
    model: m[1]!,
    column: m[2]!,
    raw: m[0],
  }));
}

export interface RefError {
  /** Object path into the semantic layer, e.g. ["models","orders","metrics","revenue","sql"]. */
  path: (string | number)[];
  message: string;
}

/**
 * Statically validate references across the semantic layer:
 * - every `${model.column}` names a model defined in the file
 * - join targets name defined models
 * - malformed `${...}` tokens are rejected
 *
 * Column existence is NOT checked here — that requires source introspection
 * and happens in the query layer (M2).
 */
export function validateRefs(layer: SemanticLayer): RefError[] {
  const errors: RefError[] = [];
  const modelNames = new Set(Object.keys(layer.models));

  const checkSql = (sql: string, path: (string | number)[]) => {
    for (const bad of sql.matchAll(MALFORMED_PATTERN)) {
      errors.push({
        path,
        message: `malformed reference "${bad[0]}" — expected \${model.column}`,
      });
    }
    for (const ref of extractRefs(sql)) {
      if (!modelNames.has(ref.model)) {
        errors.push({
          path,
          message: `reference ${ref.raw} points to unknown model "${ref.model}"`,
        });
      }
    }
  };

  for (const [modelName, model] of Object.entries(layer.models)) {
    const base = ["models", modelName];
    for (const [joinName, join] of Object.entries(model.joins ?? {})) {
      if (!modelNames.has(joinName)) {
        errors.push({
          path: [...base, "joins", joinName],
          message: `join target "${joinName}" is not a model defined in this file`,
        });
      }
      checkSql(join.on, [...base, "joins", joinName, "on"]);
    }
    for (const [metricName, metric] of Object.entries(model.metrics ?? {})) {
      checkSql(metric.sql, [...base, "metrics", metricName, "sql"]);
      metric.filters?.forEach((f, i) =>
        checkSql(f, [...base, "metrics", metricName, "filters", i]),
      );
    }
  }
  return errors;
}

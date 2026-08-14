import { extractRefs, type Metric, type Model, type SemanticLayer } from "@yunjing/core";
import type { Dialect } from "@yunjing/connectors";

/**
 * Naive MVP compiler: metric requests → a single SELECT over one base model
 * plus its directly declared joins (one hop). Documented limitations:
 * - all requested metrics must live on the same base model
 * - one_to_many joins are rejected (fan-out would double-count aggregates)
 * - query filters reference declared dimensions only
 */

export interface FilterClause {
  /** Qualified dimension name, e.g. "orders.status". */
  dimension: string;
  op: "=" | "!=" | ">" | ">=" | "<" | "<=" | "in";
  value: unknown;
}

export interface QueryRequest {
  /** Qualified metric names, e.g. ["orders.revenue"]. */
  metrics: string[];
  /** Qualified dimension names, e.g. ["orders.order_month", "users.plan"]. */
  dimensions?: string[];
  filters?: FilterClause[];
  limit?: number;
}

export interface CompiledQuery {
  sql: string;
  params: unknown[];
}

export class CompileError extends Error {}

const q = (id: string) => `"${id.replaceAll('"', '""')}"`;

const REF = /\$\{([a-z][a-z0-9_]*)\.([a-z_][a-z0-9_]*)\}/g;

function placeholder(dialect: Dialect, index: number): string {
  return dialect === "postgres" ? `$${index}` : "?";
}

/** Replace ${model.column} refs with quoted alias.column identifiers. */
function substituteRefs(sql: string): string {
  return sql.replaceAll(
    REF,
    (_m, model: string, column: string) => `${q(model)}.${q(column)}`,
  );
}

function getModel(layer: SemanticLayer, name: string): Model {
  const model = layer.models[name];
  if (!model) throw new CompileError(`unknown model "${name}"`);
  return model;
}

function splitQualified(kind: string, name: string): [string, string] {
  const parts = name.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new CompileError(`${kind} "${name}" must be qualified as model.name`);
  }
  return [parts[0], parts[1]];
}

function dimensionExpr(layer: SemanticLayer, qualified: string): string {
  const [modelName, dimName] = splitQualified("dimension", qualified);
  const model = getModel(layer, modelName);
  const dim = model.dimensions?.[dimName];
  if (!dim) {
    throw new CompileError(`unknown dimension "${qualified}"`);
  }
  const column = `${q(modelName)}.${q(dim.column)}`;
  return dim.type === "time" && dim.granularity
    ? `date_trunc('${dim.granularity}', ${column})`
    : column;
}

/**
 * Metric-level filters are pushed into each column reference as a CASE
 * expression (`sum(case when <conds> then col end)`), because metric.sql is
 * an arbitrary expression — a trailing `FILTER (WHERE ...)` clause would not
 * be valid on e.g. `sum(x) / 100.0`. Rows failing the condition yield NULL,
 * which aggregates ignore.
 */
function metricExpr(metric: Metric): string {
  if (!metric.filters?.length) return substituteRefs(metric.sql);
  const conds = metric.filters.map(substituteRefs).join(" and ");
  return metric.sql.replaceAll(
    REF,
    (_m, model: string, column: string) =>
      `(case when ${conds} then ${q(model)}.${q(column)} end)`,
  );
}

export function compileQuery(
  layer: SemanticLayer,
  request: QueryRequest,
  dialect: Dialect,
): CompiledQuery {
  if (request.metrics.length === 0) {
    throw new CompileError("at least one metric is required");
  }

  // Resolve metrics; enforce a single base model.
  const parsedMetrics = request.metrics.map((qualified) => {
    const [modelName, metricName] = splitQualified("metric", qualified);
    const metric = getModel(layer, modelName).metrics?.[metricName];
    if (!metric) throw new CompileError(`unknown metric "${qualified}"`);
    return { modelName, metricName, metric };
  });
  const baseName = parsedMetrics[0]!.modelName;
  const other = parsedMetrics.find((m) => m.modelName !== baseName);
  if (other) {
    throw new CompileError(
      `metrics span multiple models ("${baseName}", "${other.modelName}") — MVP requires a single base model`,
    );
  }
  const base = getModel(layer, baseName);

  // Work out which models are referenced anywhere in the query.
  const needed = new Set<string>([baseName]);
  const noteRefs = (sql: string) =>
    extractRefs(sql).forEach((r) => needed.add(r.model));
  for (const { metric } of parsedMetrics) {
    noteRefs(metric.sql);
    metric.filters?.forEach(noteRefs);
  }
  for (const d of request.dimensions ?? []) needed.add(splitQualified("dimension", d)[0]);
  for (const f of request.filters ?? []) needed.add(splitQualified("dimension", f.dimension)[0]);

  // Build FROM + one-hop joins declared on the base model.
  let from = `${base.table} as ${q(baseName)}`;
  for (const joinName of needed) {
    if (joinName === baseName) continue;
    const join = base.joins?.[joinName];
    if (!join) {
      throw new CompileError(
        `model "${joinName}" is used but base model "${baseName}" declares no join to it`,
      );
    }
    if (join.type === "one_to_many") {
      throw new CompileError(
        `join "${baseName}" → "${joinName}" is one_to_many; aggregates would fan out (unsupported in MVP)`,
      );
    }
    const target = getModel(layer, joinName);
    from += `\n  left join ${target.table} as ${q(joinName)} on ${substituteRefs(join.on)}`;
  }

  // SELECT list: dimensions first (aliased by qualified name), then metrics.
  const selects: string[] = [];
  const groupBy: string[] = [];
  for (const d of request.dimensions ?? []) {
    selects.push(`${dimensionExpr(layer, d)} as ${q(d)}`);
    groupBy.push(String(groupBy.length + 1));
  }
  for (const { metric, modelName, metricName } of parsedMetrics) {
    selects.push(`${metricExpr(metric)} as ${q(`${modelName}.${metricName}`)}`);
  }

  // WHERE from query-level filters, parameterized.
  const params: unknown[] = [];
  const where: string[] = [];
  for (const f of request.filters ?? []) {
    const expr = dimensionExpr(layer, f.dimension);
    if (f.op === "in") {
      const values = Array.isArray(f.value) ? f.value : [f.value];
      if (values.length === 0) throw new CompileError(`"in" filter on ${f.dimension} needs values`);
      const marks = values.map((v) => {
        params.push(v);
        return placeholder(dialect, params.length);
      });
      where.push(`${expr} in (${marks.join(", ")})`);
    } else {
      params.push(f.value);
      where.push(`${expr} ${f.op} ${placeholder(dialect, params.length)}`);
    }
  }

  let sql = `select\n  ${selects.join(",\n  ")}\nfrom ${from}`;
  if (where.length) sql += `\nwhere ${where.join(" and ")}`;
  if (groupBy.length) sql += `\ngroup by ${groupBy.join(", ")}\norder by ${groupBy.join(", ")}`;
  if (request.limit !== undefined) sql += `\nlimit ${Math.floor(request.limit)}`;

  return { sql, params };
}

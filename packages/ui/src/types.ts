/** Result rows as produced by @yunjing/query (keys are qualified names). */
export type Row = Record<string, unknown>;

/** Mirrors the metric formats in the semantic layer (@yunjing/core). */
export type ValueFormat = "number" | "percent" | "currency_usd";

/**
 * Hard rule (AGENTS.md): widgets are pure — `{spec, data}` in, JSX out.
 * No fetching, no context, no globals. This keeps generated dashboards
 * portable into any host app.
 */

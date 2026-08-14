/** A single result row: column name → value. */
export type Row = Record<string, unknown>;

export interface ColumnInfo {
  name: string;
  /** Source-native type name (e.g. "VARCHAR", "integer"). */
  type: string;
}

export interface TableInfo {
  schema: string;
  name: string;
  columns: ColumnInfo[];
}

export type Dialect = "duckdb" | "postgres";

/**
 * The narrow seam between Yunjing and any data source (ADR-000 hedge #1).
 * Everything above this interface only ever sees "something that accepts SQL".
 */
export interface Connector {
  readonly dialect: Dialect;
  /** Execute SQL with positional params (placeholder style is per-dialect). */
  execute(sql: string, params?: unknown[]): Promise<Row[]>;
  /** List user tables and columns (consumed by the Phase-2 LLM wizard too). */
  introspect(): Promise<TableInfo[]>;
  close(): Promise<void>;
}

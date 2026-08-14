import { DuckDBInstance, type DuckDBConnection } from "@duckdb/node-api";
import type { Connector, Row, TableInfo } from "./types.js";

/**
 * DuckDB connector. Also the CSV/Parquet path: DuckDB queries files in place
 * (e.g. `create view orders as select * from read_csv('orders.csv')`), so no
 * ingestion code exists anywhere in Yunjing (see VISION: not an ETL tool).
 */
export class DuckDBConnector implements Connector {
  readonly dialect = "duckdb" as const;
  private conn: DuckDBConnection | null = null;

  private constructor(private readonly instance: DuckDBInstance) {}

  /** @param path database file path, or ":memory:" (default). */
  static async connect(path = ":memory:"): Promise<DuckDBConnector> {
    return new DuckDBConnector(await DuckDBInstance.create(path));
  }

  private async connection(): Promise<DuckDBConnection> {
    this.conn ??= await this.instance.connect();
    return this.conn;
  }

  async execute(sql: string, params: unknown[] = []): Promise<Row[]> {
    const conn = await this.connection();
    const reader = await conn.runAndReadAll(
      sql,
      params as Parameters<DuckDBConnection["runAndReadAll"]>[1],
    );
    return reader.getRowObjectsJS() as Row[];
  }

  async introspect(): Promise<TableInfo[]> {
    const rows = await this.execute(
      `select table_schema, table_name, column_name, data_type
       from information_schema.columns
       where table_schema not in ('information_schema', 'pg_catalog')
       order by table_schema, table_name, ordinal_position`,
    );
    return groupColumns(rows);
  }

  async close(): Promise<void> {
    this.conn?.disconnectSync();
    this.conn = null;
  }
}

export function groupColumns(rows: Row[]): TableInfo[] {
  const tables = new Map<string, TableInfo>();
  for (const r of rows) {
    const key = `${r.table_schema}.${r.table_name}`;
    let table = tables.get(key);
    if (!table) {
      table = { schema: String(r.table_schema), name: String(r.table_name), columns: [] };
      tables.set(key, table);
    }
    table.columns.push({ name: String(r.column_name), type: String(r.data_type) });
  }
  return [...tables.values()];
}

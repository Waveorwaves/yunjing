import pg from "pg";
import type { Connector, Row, TableInfo } from "./types.js";
import { groupColumns } from "./duckdb.js";

/** Postgres connector backed by a pg Pool. Params use $1-style placeholders. */
export class PostgresConnector implements Connector {
  readonly dialect = "postgres" as const;
  private readonly pool: pg.Pool;

  constructor(connectionString: string) {
    this.pool = new pg.Pool({ connectionString });
  }

  async execute(sql: string, params: unknown[] = []): Promise<Row[]> {
    const result = await this.pool.query(sql, params);
    return result.rows as Row[];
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
    await this.pool.end();
  }
}

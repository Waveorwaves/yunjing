import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import {
  DuckDBConnector,
  PostgresConnector,
  type Connector,
  type TableInfo,
} from "@yunjing/connectors";

/**
 * M5d: the studio's active data source. One connection at a time (the studio
 * is a single-user local tool). Files (CSV/Parquet) are exposed as DuckDB
 * views — Yunjing never ingests data (VISION: not an ETL tool).
 */

export type ConnectionSpec =
  | { type: "demo" }
  | { type: "postgres"; url: string }
  | { type: "file"; path: string };

export interface ConnectionInfo {
  type: ConnectionSpec["type"];
  label: string;
}

const DEMO_DIR = join(process.cwd(), "..", "..", "examples", "demo");

interface ActiveConnection {
  info: ConnectionInfo;
  connector: Connector;
}

let active: Promise<ActiveConnection> | null = null;

async function openDemo(): Promise<ActiveConnection> {
  const connector = await DuckDBConnector.connect();
  const seed = readFileSync(join(DEMO_DIR, "seed.sql"), "utf8");
  for (const statement of seed.split(";")) {
    if (statement.trim()) await connector.execute(statement);
  }
  return { info: { type: "demo", label: "demo (in-memory DuckDB)" }, connector };
}

async function openFile(path: string): Promise<ActiveConnection> {
  const connector = await DuckDBConnector.connect();
  const name = basename(path).replace(/\.[^.]+$/, "").toLowerCase().replaceAll(/[^a-z0-9_]/g, "_");
  const reader = path.endsWith(".parquet") ? "read_parquet" : "read_csv_auto";
  // DuckDB parameter binding does not cover function args in a view DDL;
  // escape single quotes in the path instead.
  const escaped = path.replaceAll("'", "''");
  await connector.execute(
    `create view ${JSON.stringify(name)} as select * from ${reader}('${escaped}')`,
  );
  return {
    info: { type: "file", label: `${basename(path)} → view "${name}"` },
    connector,
  };
}

async function open(spec: ConnectionSpec): Promise<ActiveConnection> {
  switch (spec.type) {
    case "demo":
      return openDemo();
    case "postgres": {
      const connector = new PostgresConnector(spec.url);
      await connector.execute("select 1"); // fail fast on bad credentials
      const host = new URL(spec.url).host;
      return { info: { type: "postgres", label: `postgres (${host})` }, connector };
    }
    case "file":
      return openFile(spec.path);
  }
}

export async function connect(spec: ConnectionSpec): Promise<ConnectionInfo> {
  const previous = active;
  const next = open(spec);
  active = next;
  try {
    const { info } = await next;
    void previous?.then(({ connector }) => connector.close()).catch(() => {});
    return info;
  } catch (err) {
    active = previous; // keep the old connection on failure
    throw err;
  }
}

export async function currentConnector(): Promise<Connector> {
  active ??= openDemo();
  return (await active).connector;
}

export async function currentInfo(): Promise<ConnectionInfo> {
  active ??= openDemo();
  return (await active).info;
}

export async function introspect(): Promise<TableInfo[]> {
  return (await currentConnector()).introspect();
}

"use client";

import { useEffect, useState } from "react";
import type { TableInfo } from "@yunjing/connectors";

interface ConnectionState {
  label: string;
  tables: TableInfo[];
}

/**
 * Data source picker (M5d): demo dataset, a Postgres URL, or a local
 * CSV/Parquet path (exposed as a DuckDB view). Introspected tables are shown
 * to help writing the semantic layer against the connected source.
 */
export function ConnectBar() {
  const [conn, setConn] = useState<ConnectionState | null>(null);
  const [kind, setKind] = useState<"demo" | "postgres" | "file">("demo");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTables, setShowTables] = useState(false);

  useEffect(() => {
    fetch("/api/connection")
      .then(async (res) => {
        const body = (await res.json()) as {
          info?: { label: string };
          tables?: TableInfo[];
          error?: string;
        };
        if (body.info) setConn({ label: body.info.label, tables: body.tables ?? [] });
      })
      .catch(() => {});
  }, []);

  const connectTo = async () => {
    setBusy(true);
    setError(null);
    const spec =
      kind === "demo"
        ? { type: "demo" }
        : kind === "postgres"
          ? { type: "postgres", url: value }
          : { type: "file", path: value };
    try {
      const res = await fetch("/api/connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(spec),
      });
      const body = (await res.json()) as {
        info?: { label: string };
        tables?: TableInfo[];
        error?: string;
      };
      if (!res.ok || !body.info) {
        setError(body.error ?? "connection failed");
      } else {
        setConn({ label: body.info.label, tables: body.tables ?? [] });
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="connect-bar">
      <div className="connect-row">
        <span className="connect-label">
          source: <strong>{conn?.label ?? "connecting…"}</strong>
        </span>
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as typeof kind)}
        >
          <option value="demo">demo dataset</option>
          <option value="postgres">Postgres URL</option>
          <option value="file">CSV/Parquet path</option>
        </select>
        {kind !== "demo" && (
          <input
            placeholder={
              kind === "postgres"
                ? "postgres://user:pass@host:5432/db"
                : "/path/to/data.csv"
            }
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
        <button onClick={connectTo} disabled={busy || (kind !== "demo" && !value)}>
          {busy ? "connecting…" : "Connect"}
        </button>
        <button className="linkish" onClick={() => setShowTables((s) => !s)}>
          {showTables ? "hide tables" : `tables (${conn?.tables.length ?? 0})`}
        </button>
      </div>
      {error && <div className="connect-error">{error}</div>}
      {showTables && conn && (
        <div className="connect-tables">
          {conn.tables.map((t) => (
            <div key={`${t.schema}.${t.name}`} className="table-info">
              <code>
                {t.schema}.{t.name}
              </code>
              <span>
                {t.columns.map((c) => `${c.name} (${c.type.toLowerCase()})`).join(", ")}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

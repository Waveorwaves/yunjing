import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadSemanticLayer, type SemanticLayer } from "@yunjing/core";
import { DuckDBConnector } from "@yunjing/connectors";
import { runQuery } from "./index.js";

const example = (file: string) =>
  readFileSync(
    fileURLToPath(new URL(`../../../examples/demo/${file}`, import.meta.url)),
    "utf8",
  );

// Tests use a tiny hand-written dataset (stable exact-value assertions);
// the demo ships a larger generated one (examples/demo/generate-seed.mjs).
const fixture = (file: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${file}`, import.meta.url)), "utf8");

let connector: DuckDBConnector;
let layer: SemanticLayer;

beforeAll(async () => {
  const loaded = loadSemanticLayer(example("semantic.yunjing.yaml"));
  if (!loaded.ok) throw new Error("demo layer failed to load");
  layer = loaded.layer;

  connector = await DuckDBConnector.connect();
  for (const statement of fixture("tiny-saas.seed.sql").split(";")) {
    if (statement.trim()) await connector.execute(statement);
  }
});

afterAll(async () => {
  await connector.close();
});

describe("runQuery against DuckDB (demo dataset)", () => {
  it("computes revenue by month, excluding refunds", async () => {
    const rows = await runQuery(connector, layer, {
      metrics: ["orders.revenue"],
      dimensions: ["orders.order_month"],
    });
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => Number(r["orders.revenue"]))).toEqual([75, 10]);
  });

  it("computes revenue grouped by a joined dimension (users.plan)", async () => {
    const rows = await runQuery(connector, layer, {
      metrics: ["orders.revenue", "orders.order_count"],
      dimensions: ["users.plan"],
    });
    const byPlan = Object.fromEntries(
      rows.map((r) => [r["users.plan"], Number(r["orders.revenue"])]),
    );
    expect(byPlan).toEqual({ free: 10, pro: 75 });
    const counts = Object.fromEntries(
      rows.map((r) => [r["users.plan"], Number(r["orders.order_count"])]),
    );
    // order_count has no status filter: refunded pro order counts too
    expect(counts).toEqual({ free: 1, pro: 3 });
  });

  it("applies parameterized query filters", async () => {
    const rows = await runQuery(connector, layer, {
      metrics: ["orders.revenue"],
      filters: [{ dimension: "users.country", op: "=", value: "US" }],
    });
    expect(Number(rows[0]!["orders.revenue"])).toBe(75);
  });

  it("computes active users on the users model", async () => {
    const rows = await runQuery(connector, layer, {
      metrics: ["users.active_users"],
    });
    expect(Number(rows[0]!["users.active_users"])).toBe(2);
  });

  it("introspects the demo schema", async () => {
    const tables = await connector.introspect();
    const names = tables.map((t) => t.name).sort();
    expect(names).toEqual(["orders", "users"]);
    const orders = tables.find((t) => t.name === "orders")!;
    expect(orders.columns.map((c) => c.name)).toContain("amount_cents");
  });
});

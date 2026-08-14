import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadSemanticLayer, type SemanticLayer } from "@yunjing/core";
import { CompileError, compileQuery } from "./compile.js";

const demoSource = readFileSync(
  fileURLToPath(new URL("../../../examples/demo/semantic.yunjing.yaml", import.meta.url)),
  "utf8",
);

function demoLayer(): SemanticLayer {
  const result = loadSemanticLayer(demoSource);
  if (!result.ok) throw new Error("demo layer failed to load");
  return result.layer;
}

describe("compileQuery", () => {
  const layer = demoLayer();

  it("compiles a grouped metric query (snapshot)", () => {
    const { sql, params } = compileQuery(
      layer,
      { metrics: ["orders.revenue"], dimensions: ["orders.order_month"] },
      "duckdb",
    );
    expect(params).toEqual([]);
    expect(sql).toMatchInlineSnapshot(`
      "select
        date_trunc('month', "orders"."created_at") as "orders.order_month",
        sum((case when "orders"."status" = 'completed' then "orders"."amount_cents" end)) / 100.0 as "orders.revenue"
      from main.orders as "orders"
      group by 1
      order by 1"
    `);
  });

  it("joins a dimension model one hop from the base", () => {
    const { sql } = compileQuery(
      layer,
      { metrics: ["orders.revenue"], dimensions: ["users.plan"] },
      "duckdb",
    );
    expect(sql).toContain(
      `left join main.users as "users" on "orders"."user_id" = "users"."id"`,
    );
  });

  it("parameterizes filters per dialect", () => {
    const request = {
      metrics: ["orders.order_count"],
      filters: [
        { dimension: "orders.status", op: "=" as const, value: "completed" },
        { dimension: "users.plan", op: "in" as const, value: ["pro", "free"] },
      ],
    };
    const duck = compileQuery(layer, request, "duckdb");
    expect(duck.sql).toContain(`where "orders"."status" = ? and "users"."plan" in (?, ?)`);
    expect(duck.params).toEqual(["completed", "pro", "free"]);

    const pg = compileQuery(layer, request, "postgres");
    expect(pg.sql).toContain(`where "orders"."status" = $1 and "users"."plan" in ($2, $3)`);
  });

  it("rejects metrics spanning models", () => {
    expect(() =>
      compileQuery(
        layer,
        { metrics: ["orders.revenue", "users.active_users"] },
        "duckdb",
      ),
    ).toThrow(CompileError);
  });

  it("rejects unknown metrics and unjoined models", () => {
    expect(() => compileQuery(layer, { metrics: ["orders.nope"] }, "duckdb")).toThrow(
      /unknown metric/,
    );
    expect(() =>
      compileQuery(
        layer,
        { metrics: ["users.active_users"], dimensions: ["orders.status"] },
        "duckdb",
      ),
    ).toThrow(/declares no join/);
  });
});

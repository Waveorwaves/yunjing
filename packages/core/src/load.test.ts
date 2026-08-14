import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { extractRefs, loadSemanticLayer } from "./index.js";

const demoPath = fileURLToPath(
  new URL("../../../examples/demo/semantic.yunjing.yaml", import.meta.url),
);
const demoSource = readFileSync(demoPath, "utf8");

describe("loadSemanticLayer", () => {
  it("loads the demo semantic layer", () => {
    const result = loadSemanticLayer(demoSource);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.keys(result.layer.models)).toEqual(["users", "orders"]);
    expect(result.layer.models.orders?.metrics?.revenue?.format).toBe(
      "currency_usd",
    );
  });

  it("reports YAML syntax errors with a line number", () => {
    const result = loadSemanticLayer("version: 1\n  bad_indent: true\n");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0]?.line).toBeDefined();
  });

  it("anchors schema violations to a line", () => {
    const source = [
      "version: 1",
      "source: db",
      "models:",
      "  orders:",
      "    table: main.orders",
      "    dimensions:",
      "      when: { column: created_at, type: string, granularity: month }",
    ].join("\n");
    const result = loadSemanticLayer(source);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const issue = result.issues.find((i) => i.path.includes("granularity"));
    expect(issue?.message).toMatch(/time dimensions/);
    expect(issue?.line).toBe(7);
  });

  it("rejects references to unknown models", () => {
    const source = [
      "version: 1",
      "source: db",
      "models:",
      "  orders:",
      "    table: main.orders",
      "    metrics:",
      "      revenue:",
      "        sql: sum(${payments.amount})",
    ].join("\n");
    const result = loadSemanticLayer(source);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0]?.message).toMatch(/unknown model "payments"/);
    expect(result.issues[0]?.line).toBe(8);
  });

  it("rejects unknown keys (strict schema)", () => {
    const result = loadSemanticLayer(
      "version: 1\nsource: db\nmodels: {}\ntypo_key: 1\n",
    );
    expect(result.ok).toBe(false);
  });

  it("round-trips Document edits preserving comments (ADR-001 hardening #2)", () => {
    const result = loadSemanticLayer(demoSource);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    result.doc.setIn(
      ["models", "orders", "metrics", "revenue", "description"],
      "Completed order revenue (USD)",
    );
    const out = String(result.doc);
    // comments survive
    expect(out).toContain("# Amounts are stored in cents; expose dollars.");
    expect(out).toContain("# Demo semantic layer: a small SaaS");
    // edit applied, still valid
    expect(out).toContain("Completed order revenue (USD)");
    const reparsed = loadSemanticLayer(out);
    expect(reparsed.ok).toBe(true);
  });
});

describe("extractRefs", () => {
  it("extracts model.column pairs", () => {
    expect(extractRefs("sum(${orders.amount_cents}) / ${orders.count}")).toEqual([
      { model: "orders", column: "amount_cents", raw: "${orders.amount_cents}" },
      { model: "orders", column: "count", raw: "${orders.count}" },
    ]);
  });
});

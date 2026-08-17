import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  loadDashboard,
  loadSemanticLayer,
  type Dashboard,
  type SemanticLayer,
} from "@yunjing/core";
import { generateDashboard, GenerateError } from "./generate.js";

const example = (file: string) =>
  readFileSync(
    fileURLToPath(new URL(`../../../examples/demo/${file}`, import.meta.url)),
    "utf8",
  );
const pkgRoot = fileURLToPath(new URL("..", import.meta.url));
const outDir = `${pkgRoot}.tmp-gen`;

let layer: SemanticLayer;
let dashboard: Dashboard;

beforeAll(() => {
  const l = loadSemanticLayer(example("semantic.yunjing.yaml"));
  const d = loadDashboard(example("overview.dashboard.yaml"));
  if (!l.ok || !d.ok) throw new Error("demo specs failed to load");
  layer = l.layer;
  dashboard = d.dashboard;
});

afterAll(() => {
  rmSync(outDir, { recursive: true, force: true });
});

describe("generateDashboard", () => {
  it("derives queries and emits the three files", () => {
    const files = generateDashboard(layer, dashboard);
    expect(files.map((f) => f.path)).toEqual([
      "runtime.tsx",
      "queries.ts",
      "Dashboard.tsx",
    ]);
    const queries = files.find((f) => f.path === "queries.ts")!.content;
    expect(queries).toContain(`revenue_kpi: {"metrics":["orders.revenue"]}`);
    expect(queries).toContain(
      `revenue_by_month: {"metrics":["orders.revenue"],"dimensions":["orders.order_month"]}`,
    );

    const dash = files.find((f) => f.path === "Dashboard.tsx")!.content;
    expect(dash).toContain("export function DemoSaaSOverview()");
    // formats follow the semantic layer (ADR-002 #3)
    expect(dash).toContain(`"format":"currency_usd"`);
    // grid placement from position
    expect(dash).toContain(`gridColumn: "4 / span 9"`);
    // no raw SQL anywhere in generated output
    expect(dash).not.toMatch(/select |sum\(/i);
  });

  it("rejects dashboards referencing unknown names", () => {
    const bad: Dashboard = structuredClone(dashboard);
    bad.widgets.revenue_kpi = {
      ...(bad.widgets.revenue_kpi as Extract<Dashboard["widgets"][string], { type: "kpi" }>),
      metric: "orders.nonexistent",
    };
    expect(() => generateDashboard(layer, bad)).toThrow(GenerateError);
  });

  it("generated code passes tsc --strict and eslint (CI headline guarantee)", () => {
    rmSync(outDir, { recursive: true, force: true });
    mkdirSync(outDir, { recursive: true });
    for (const f of generateDashboard(layer, dashboard)) {
      writeFileSync(`${outDir}/${f.path}`, f.content);
    }

    execFileSync(
      "pnpm",
      [
        "exec", "tsc", "--noEmit", "--strict", "--jsx", "react-jsx",
        "--module", "nodenext", "--moduleResolution", "nodenext",
        "--skipLibCheck", "--target", "es2022",
        `${outDir}/runtime.tsx`, `${outDir}/queries.ts`, `${outDir}/Dashboard.tsx`,
      ],
      { cwd: pkgRoot, stdio: "pipe" },
    );

    execFileSync("pnpm", ["exec", "eslint", "--no-ignore", outDir], {
      cwd: pkgRoot,
      stdio: "pipe",
    });
  }, 60_000);
});

// End-to-end smoke run over the demo dataset. Run from repo root:
//   pnpm build && node examples/demo/smoke.mjs
// Exercises: spec loading -> cross-validation -> query derivation ->
// SQL compilation -> execution on DuckDB -> code generation.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  loadDashboard,
  loadSemanticLayer,
  validateDashboardAgainstLayer,
} from "../../packages/core/dist/index.js";
import { DuckDBConnector } from "../../packages/connectors/dist/index.js";
import { compileQuery, runQuery } from "../../packages/query/dist/index.js";
import { deriveQuery, generateDashboard } from "../../packages/codegen/dist/index.js";

const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const fail = (msg, details) => {
  console.error(`✗ ${msg}`);
  if (details) console.error(details);
  process.exit(1);
};

// 1. Load and validate both spec files
const layerResult = loadSemanticLayer(readFileSync(here("semantic.yunjing.yaml"), "utf8"));
if (!layerResult.ok) fail("semantic layer invalid", layerResult.issues);
const dashResult = loadDashboard(readFileSync(here("overview.dashboard.yaml"), "utf8"));
if (!dashResult.ok) fail("dashboard spec invalid", dashResult.issues);
const layer = layerResult.layer;
const dashboard = dashResult.dashboard;

const crossIssues = validateDashboardAgainstLayer(dashboard, layer);
if (crossIssues.length) fail("dashboard/layer mismatch", crossIssues);
console.log(`✓ specs valid: ${Object.keys(layer.models).length} models, ${Object.keys(dashboard.widgets).length} widgets`);

// 2. Seed an in-memory DuckDB with the demo dataset
const connector = await DuckDBConnector.connect();
for (const stmt of readFileSync(here("seed.sql"), "utf8").split(";")) {
  if (stmt.trim()) await connector.execute(stmt);
}
console.log("✓ demo data seeded into in-memory DuckDB");

// 3. For every widget: derive its query, show the SQL, run it
for (const [name, widget] of Object.entries(dashboard.widgets)) {
  const request = deriveQuery(widget);
  const { sql } = compileQuery(layer, request, connector.dialect);
  const rows = await runQuery(connector, layer, request);
  console.log(`\n── widget "${name}" (${widget.type}) ──`);
  console.log(sql.split("\n").map((l) => `  ${l}`).join("\n"));
  console.table(rows.map((r) => Object.fromEntries(
    Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "bigint" ? Number(v) : v]),
  )));
}
await connector.close();

// 4. Generate the dashboard code
const files = generateDashboard(layer, dashboard);
console.log(`✓ codegen produced: ${files.map((f) => `${f.path} (${f.content.length}B)`).join(", ")}`);
console.log("\nAll pipeline stages passed.");

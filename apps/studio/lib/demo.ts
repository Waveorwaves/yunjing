import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  loadDashboard,
  loadSemanticLayer,
  type Dashboard,
  type SemanticLayer,
} from "@yunjing/core";
import { DuckDBConnector, type Connector } from "@yunjing/connectors";

/**
 * M5a: the studio is hardwired to the examples/demo project (in-memory
 * DuckDB seeded once per server process). The connect screen (M5 exit
 * criteria) replaces this with user-chosen sources.
 */

const DEMO_DIR = join(process.cwd(), "..", "..", "examples", "demo");

export type SpecFile = "semantic" | "dashboard";

export function specPath(file: SpecFile): string {
  return join(
    DEMO_DIR,
    file === "semantic" ? "semantic.yunjing.yaml" : "overview.dashboard.yaml",
  );
}

export function readSpec(file: SpecFile): string {
  return readFileSync(specPath(file), "utf8");
}

export function demoSpecs(): { layer: SemanticLayer; dashboard: Dashboard } {
  const layerResult = loadSemanticLayer(
    readFileSync(join(DEMO_DIR, "semantic.yunjing.yaml"), "utf8"),
  );
  if (!layerResult.ok) {
    throw new Error(`demo semantic layer invalid: ${JSON.stringify(layerResult.issues)}`);
  }
  const dashResult = loadDashboard(
    readFileSync(join(DEMO_DIR, "overview.dashboard.yaml"), "utf8"),
  );
  if (!dashResult.ok) {
    throw new Error(`demo dashboard invalid: ${JSON.stringify(dashResult.issues)}`);
  }
  return { layer: layerResult.layer, dashboard: dashResult.dashboard };
}

let connectorPromise: Promise<Connector> | null = null;

export function demoConnector(): Promise<Connector> {
  connectorPromise ??= (async () => {
    const connector = await DuckDBConnector.connect();
    const seed = readFileSync(join(DEMO_DIR, "seed.sql"), "utf8");
    for (const statement of seed.split(";")) {
      if (statement.trim()) await connector.execute(statement);
    }
    return connector;
  })();
  return connectorPromise;
}

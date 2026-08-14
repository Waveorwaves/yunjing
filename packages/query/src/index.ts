import type { SemanticLayer } from "@yunjing/core";
import type { Connector, Row } from "@yunjing/connectors";
import { compileQuery, type QueryRequest } from "./compile.js";

export * from "./compile.js";

/** Compile a request against the semantic layer and run it on a connector. */
export async function runQuery(
  connector: Connector,
  layer: SemanticLayer,
  request: QueryRequest,
): Promise<Row[]> {
  const { sql, params } = compileQuery(layer, request, connector.dialect);
  return connector.execute(sql, params);
}

export const PACKAGE_NAME = "@yunjing/query";

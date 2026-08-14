import { z } from "zod";
import { semanticLayerSchema } from "./schema.js";

/**
 * JSON Schema for the semantic layer file, generated from the Zod schema.
 * Shipped so editors (via yaml-language-server) get autocomplete and inline
 * validation when hand-editing semantic.yunjing.yaml (ADR-001 hardening #1).
 */
export function semanticLayerJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(semanticLayerSchema, { io: "input" }) as Record<
    string,
    unknown
  >;
}

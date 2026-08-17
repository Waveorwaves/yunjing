import { z } from "zod";
import { semanticLayerSchema } from "./schema.js";
import { dashboardSchema } from "./dashboard.js";

/**
 * JSON Schemas for the spec files, generated from the Zod schemas.
 * Shipped so editors (via yaml-language-server) get autocomplete and inline
 * validation when hand-editing the YAML files (ADR-001 hardening #1).
 */
export function semanticLayerJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(semanticLayerSchema, { io: "input" }) as Record<
    string,
    unknown
  >;
}

export function dashboardJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(dashboardSchema, { io: "input" }) as Record<
    string,
    unknown
  >;
}

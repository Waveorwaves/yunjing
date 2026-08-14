import { z } from "zod";

/**
 * Zod schemas for the Yunjing semantic layer file (ADR-001, YAML canonical).
 * These schemas are the single source of validation truth; the JSON Schema
 * for editor autocomplete is generated from them (see json-schema.ts).
 */

const identifier = z
  .string()
  .regex(
    /^[a-z][a-z0-9_]*$/,
    "must be snake_case starting with a letter (e.g. order_month)",
  );

const metaBag = z.record(z.string(), z.unknown());

export const dimensionTypeSchema = z.enum(["string", "number", "boolean", "time"]);

export const timeGranularitySchema = z.enum([
  "year",
  "quarter",
  "month",
  "week",
  "day",
  "hour",
]);

export const dimensionSchema = z
  .object({
    column: z.string().min(1),
    type: dimensionTypeSchema,
    granularity: timeGranularitySchema.optional(),
    description: z.string().optional(),
    meta: metaBag.optional(),
  })
  .strict()
  .refine((d) => d.granularity === undefined || d.type === "time", {
    message: "granularity is only allowed on time dimensions",
    path: ["granularity"],
  });

export const metricFormatSchema = z.enum([
  "number",
  "percent",
  "currency_usd",
]);

export const metricSchema = z
  .object({
    sql: z.string().min(1),
    filters: z.array(z.string().min(1)).optional(),
    description: z.string().optional(),
    format: metricFormatSchema.optional(),
    meta: metaBag.optional(),
  })
  .strict();

export const joinTypeSchema = z.enum([
  "many_to_one",
  "one_to_one",
  "one_to_many",
]);

export const joinSchema = z
  .object({
    on: z.string().min(1),
    type: joinTypeSchema,
    meta: metaBag.optional(),
  })
  .strict();

export const modelSchema = z
  .object({
    table: z.string().min(1),
    primary_key: z.string().optional(),
    description: z.string().optional(),
    joins: z.record(identifier, joinSchema).optional(),
    dimensions: z.record(identifier, dimensionSchema).optional(),
    metrics: z.record(identifier, metricSchema).optional(),
    meta: metaBag.optional(),
  })
  .strict();

export const semanticLayerSchema = z
  .object({
    version: z.literal(1),
    source: z.string().min(1),
    models: z.record(identifier, modelSchema),
    meta: metaBag.optional(),
  })
  .strict();

export type Dimension = z.infer<typeof dimensionSchema>;
export type DimensionType = z.infer<typeof dimensionTypeSchema>;
export type TimeGranularity = z.infer<typeof timeGranularitySchema>;
export type Metric = z.infer<typeof metricSchema>;
export type MetricFormat = z.infer<typeof metricFormatSchema>;
export type Join = z.infer<typeof joinSchema>;
export type JoinType = z.infer<typeof joinTypeSchema>;
export type Model = z.infer<typeof modelSchema>;
export type SemanticLayer = z.infer<typeof semanticLayerSchema>;

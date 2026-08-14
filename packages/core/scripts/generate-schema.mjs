// Regenerates schema/semantic-layer.schema.json from the Zod schema.
// Run after build: pnpm --filter @yunjing/core schema
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { semanticLayerJsonSchema } from "../dist/index.js";

const outDir = fileURLToPath(new URL("../schema/", import.meta.url));
mkdirSync(outDir, { recursive: true });
writeFileSync(
  `${outDir}semantic-layer.schema.json`,
  JSON.stringify(semanticLayerJsonSchema(), null, 2) + "\n",
);
console.log("wrote schema/semantic-layer.schema.json");

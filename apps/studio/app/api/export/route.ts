import { mkdirSync, writeFileSync } from "node:fs";
import { isAbsolute, join, normalize } from "node:path";
import { NextResponse } from "next/server";
import { generateDashboard, GenerateError } from "@yunjing/codegen";
import { demoSpecs } from "@/lib/demo";

/**
 * Export the current (saved) specs as React code. Writes into a directory
 * relative to the project (default "generated/") or an absolute target the
 * user chooses — it's a local tool operating on the user's own machine.
 */
export async function POST(req: Request): Promise<NextResponse> {
  try {
    const { targetDir } = (await req.json().catch(() => ({}))) as {
      targetDir?: string;
    };
    const { layer, dashboard } = demoSpecs();
    const files = generateDashboard(layer, dashboard);

    const base = targetDir?.trim()
      ? isAbsolute(targetDir)
        ? normalize(targetDir)
        : join(process.cwd(), "..", "..", "examples", "demo", normalize(targetDir))
      : join(process.cwd(), "..", "..", "examples", "demo", "generated");

    mkdirSync(base, { recursive: true });
    for (const f of files) writeFileSync(join(base, f.path), f.content);
    return NextResponse.json({
      dir: base,
      files: files.map((f) => f.path),
    });
  } catch (err) {
    const status = err instanceof GenerateError ? 400 : 500;
    return NextResponse.json({ error: String(err) }, { status });
  }
}

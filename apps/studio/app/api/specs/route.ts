import { writeFileSync } from "node:fs";
import { NextResponse } from "next/server";
import {
  loadDashboard,
  loadSemanticLayer,
  validateDashboardAgainstLayer,
} from "@yunjing/core";
import { readSpec, specPath, type SpecFile } from "@/lib/demo";

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    semantic: readSpec("semantic"),
    dashboard: readSpec("dashboard"),
  });
}

/**
 * Save a spec file. Validation is enforced server-side so files on disk are
 * always loadable (the editor UI blocks saving invalid content anyway).
 */
export async function PUT(req: Request): Promise<NextResponse> {
  const { file, content } = (await req.json()) as {
    file: SpecFile;
    content: string;
  };
  if (file !== "semantic" && file !== "dashboard") {
    return NextResponse.json({ error: "unknown spec file" }, { status: 400 });
  }

  if (file === "semantic") {
    const result = loadSemanticLayer(content);
    if (!result.ok) {
      return NextResponse.json({ issues: result.issues }, { status: 400 });
    }
    // The dashboard on disk must stay consistent with the new layer.
    const dash = loadDashboard(readSpec("dashboard"));
    if (dash.ok) {
      const cross = validateDashboardAgainstLayer(dash.dashboard, result.layer);
      if (cross.length > 0) {
        return NextResponse.json(
          { issues: cross.map((i) => ({ ...i, message: `dashboard breaks: ${i.message}` })) },
          { status: 409 },
        );
      }
    }
  } else {
    const result = loadDashboard(content);
    if (!result.ok) {
      return NextResponse.json({ issues: result.issues }, { status: 400 });
    }
    const layerResult = loadSemanticLayer(readSpec("semantic"));
    if (layerResult.ok) {
      const cross = validateDashboardAgainstLayer(result.dashboard, layerResult.layer);
      if (cross.length > 0) {
        return NextResponse.json({ issues: cross }, { status: 400 });
      }
    }
  }

  writeFileSync(specPath(file), content);
  return NextResponse.json({ ok: true });
}

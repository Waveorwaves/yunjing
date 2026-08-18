import { NextResponse } from "next/server";
import { CompileError, runQuery, type QueryRequest } from "@yunjing/query";
import { demoSpecs } from "@/lib/demo";
import { currentConnector } from "@/lib/connection";

/** JSON-safe rows: BigInt -> number, Date -> ISO date string. */
function toJsonRows(rows: Record<string, unknown>[]) {
  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => [
        k,
        typeof v === "bigint"
          ? Number(v)
          : v instanceof Date
            ? v.toISOString().slice(0, 10)
            : v,
      ]),
    ),
  );
}

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const request = (await req.json()) as QueryRequest;
    const { layer } = demoSpecs();
    const connector = await currentConnector();
    const rows = await runQuery(connector, layer, request);
    return NextResponse.json({ rows: toJsonRows(rows) });
  } catch (err) {
    const status = err instanceof CompileError ? 400 : 500;
    return NextResponse.json({ error: String(err) }, { status });
  }
}

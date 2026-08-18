import { NextResponse } from "next/server";
import { connect, currentInfo, introspect, type ConnectionSpec } from "@/lib/connection";

export async function GET(): Promise<NextResponse> {
  try {
    const [info, tables] = [await currentInfo(), await introspect()];
    return NextResponse.json({ info, tables });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const spec = (await req.json()) as ConnectionSpec;
    if (!["demo", "postgres", "file"].includes(spec.type)) {
      return NextResponse.json({ error: "unknown connection type" }, { status: 400 });
    }
    const info = await connect(spec);
    const tables = await introspect();
    return NextResponse.json({ info, tables });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 });
  }
}

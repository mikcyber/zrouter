import { NextRequest, NextResponse } from "next/server";
import { getProjectsRoot, setProjectsRoot } from "@/lib/gateway/filesystem";

export const runtime = "nodejs";

export async function GET() {
  try {
    const root = await getProjectsRoot();
    return NextResponse.json({ ok: true, root });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body?.path || typeof body.path !== "string") {
      return NextResponse.json({ ok: false, error: "An absolute local folder path is required" }, { status: 400 });
    }

    const root = await setProjectsRoot(body.path);
    return NextResponse.json({ ok: true, root });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
}

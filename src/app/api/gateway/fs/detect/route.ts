// Z.ROUTER — /api/gateway/fs/detect
// GET: detect project context (language, framework, deps, file tree) from a server path.
// Query: ?path=my-project

import { NextRequest, NextResponse } from "next/server";
import { detectProject } from "@/lib/gateway/filesystem";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const userPath = req.nextUrl.searchParams.get("path") ?? "";
    const ctx = await detectProject(userPath);
    return NextResponse.json({ ok: true, context: ctx });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

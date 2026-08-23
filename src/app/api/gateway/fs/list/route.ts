// Z.ROUTER — /api/gateway/fs/list
// GET: list directory contents (sandboxed to projects root).
// Query: ?path=subfolder (empty = root)

import { NextRequest, NextResponse } from "next/server";
import { listDir, getProjectsRoot } from "@/lib/gateway/filesystem";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const userPath = req.nextUrl.searchParams.get("path") ?? "";
    const entries = await listDir(userPath);
    const root = await getProjectsRoot();
    return NextResponse.json({ ok: true, path: userPath || ".", root, entries });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message, entries: [] }, { status: 500 });
  }
}

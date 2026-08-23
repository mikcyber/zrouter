// Z.ROUTER — /api/gateway/fs/read
// GET: read a file's content (sandboxed).
// Query: ?path=relative/path/to/file.ts

import { NextRequest, NextResponse } from "next/server";
import { readFile } from "@/lib/gateway/filesystem";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const userPath = req.nextUrl.searchParams.get("path") ?? "";
    if (!userPath) {
      return NextResponse.json({ error: "path is required" }, { status: 400 });
    }
    const result = await readFile(userPath);
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

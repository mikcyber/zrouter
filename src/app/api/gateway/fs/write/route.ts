// Z.ROUTER — /api/gateway/fs/write
// POST: write content to a file (save generated code back to disk).
// Body: { path: "relative/path.ts", content: "..." }

import { NextRequest, NextResponse } from "next/server";
import { writeFile } from "@/lib/gateway/filesystem";
import { logger } from "@/lib/gateway/logger";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const path: string = body?.path;
    const content: string = body?.content;
    if (!path || typeof path !== "string") {
      return NextResponse.json({ error: "path is required" }, { status: 400 });
    }
    if (typeof content !== "string") {
      return NextResponse.json({ error: "content must be a string" }, { status: 400 });
    }
    const result = await writeFile(path, content);
    logger.info("System", `File written: ${result.path} (${result.size} bytes)`);
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    logger.error("System", `File write failed: ${e.message}`);
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

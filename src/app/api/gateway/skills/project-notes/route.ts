import { NextRequest, NextResponse } from "next/server";
import { readWorkspaceNotes } from "@/lib/gateway/filesystem";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const query = typeof body?.query === "string" ? body.query.slice(0, 160) : "";
    const notes = await readWorkspaceNotes(query);
    const content = notes.map((note) => `## ${note.path}\n${note.content}`).join("\n\n");
    return NextResponse.json({ ok: true, notes: notes.map(({ path }) => ({ path })), content, truncated: notes.length >= 12 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
}

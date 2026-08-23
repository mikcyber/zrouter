import { NextRequest, NextResponse } from "next/server";
import { listTerminalSessions, startTerminalSession, stopTerminalSession } from "@/lib/gateway/terminal-runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    return NextResponse.json({ ok: true, sessions: await listTerminalSessions() });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message, sessions: [] }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { action?: string; confirmed?: boolean; id?: string; label?: string; command?: string };

    if (body.action === "start") {
      if (body.confirmed !== true) {
        return NextResponse.json({
          ok: false,
          requiresConfirmation: true,
          error: "Starting a terminal runs the selected workspace package script with the local OS permissions of Z.ROUTER.",
        }, { status: 409 });
      }
      if (!body.label || !body.command) return NextResponse.json({ ok: false, error: "label and command are required" }, { status: 400 });
      const session = await startTerminalSession({ label: body.label, command: body.command });
      return NextResponse.json({ ok: true, session });
    }

    if (body.action === "stop") {
      if (!body.id) return NextResponse.json({ ok: false, error: "id is required" }, { status: 400 });
      return NextResponse.json({ ok: true, session: await stopTerminalSession(body.id) });
    }

    return NextResponse.json({ ok: false, error: "action must be start or stop" }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

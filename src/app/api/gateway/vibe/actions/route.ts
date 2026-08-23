import { NextRequest, NextResponse } from "next/server";
import { approveAndStartAction, listActionConsole, rejectAction, requestAction, stopActionRun } from "@/lib/gateway/action-runner";

export const runtime = "nodejs";

function text(value: unknown, label: string) {
  if (typeof value !== "string" || !value.trim() || value.length > 128) throw new Error(`${label} is required`);
  return value.trim();
}

export async function GET(req: NextRequest) {
  try {
    const projectId = text(new URL(req.url).searchParams.get("projectId"), "Project ID");
    return NextResponse.json({ ok: true, ...(await listActionConsole(projectId)) });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = text(body?.action, "Action");
    if (action === "request") {
      const projectId = text(body?.projectId, "Project ID");
      const actionId = text(body?.actionId, "Catalog action ID");
      const approval = await requestAction(projectId, actionId);
      return NextResponse.json({ ok: true, approval });
    }
    if (action === "reject") {
      const approvalId = text(body?.approvalId, "Approval ID");
      const approval = await rejectAction(approvalId);
      return NextResponse.json({ ok: true, approval });
    }
    if (action === "approve") {
      if (body?.confirmed !== true) return NextResponse.json({ ok: false, requiresConfirmation: true, error: "Confirm the exact approved action before starting it." }, { status: 409 });
      const approvalId = text(body?.approvalId, "Approval ID");
      const run = await approveAndStartAction(approvalId);
      return NextResponse.json({ ok: true, run });
    }
    if (action === "stop") {
      const runId = text(body?.runId, "Run ID");
      const run = await stopActionRun(runId);
      return NextResponse.json({ ok: true, run });
    }
    throw new Error("Unsupported Action Console operation");
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
}

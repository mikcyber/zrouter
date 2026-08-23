import { NextRequest, NextResponse } from "next/server";
import { clearWorkspace, detectProject, getWorkspaceInfo, setWorkspace } from "@/lib/gateway/filesystem";
import { refreshProjectIntelligence, registerAndActivateProject } from "@/lib/gateway/vibe-projects";

export const runtime = "nodejs";

export async function GET() {
  try {
    const workspace = await getWorkspaceInfo();
    return NextResponse.json({ ok: true, workspace });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (typeof body?.path !== "string") {
      return NextResponse.json({ ok: false, error: "A project folder path is required" }, { status: 400 });
    }

    const workspace = await setWorkspace(body.path);
    const context = await detectProject(workspace.workspace ?? "");
    const project = await registerAndActivateProject(workspace.workspace ?? "");
    const intelligence = await refreshProjectIntelligence(project.id);
    return NextResponse.json({ ok: true, workspace, context, project: intelligence });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
}

export async function DELETE() {
  try {
    await clearWorkspace();
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

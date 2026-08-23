import { NextRequest, NextResponse } from "next/server";
import { getPreviewStatus, startPreview, stopPreview } from "@/lib/gateway/preview-runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    return NextResponse.json({ ok: true, preview: await getPreviewStatus() });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { action?: string; confirmed?: boolean };
    if (body.action === "stop") return NextResponse.json({ ok: true, preview: await stopPreview() });

    if (body.action === "start") {
      if (body.confirmed !== true) {
        return NextResponse.json({
          ok: false,
          requiresConfirmation: true,
          error: "Starting a preview runs the selected workspace's package.json dev script with the local OS permissions of Z.ROUTER.",
          preview: await getPreviewStatus(),
        }, { status: 409 });
      }
      return NextResponse.json({ ok: true, preview: await startPreview() });
    }

    return NextResponse.json({ ok: false, error: "action must be start or stop" }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

// Z.ROUTER — /api/gateway/requests/[id]
// GET a single request by ID, including the stored prompt snapshots.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const { id } = await params;
    const r = await db.request.findUnique({ where: { id } });
    if (!r) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({
      id: r.id,
      time: r.createdAt.toISOString(),
      clientName: r.clientName,
      taskType: r.taskType,
      modelRequested: r.modelRequested,
      modelRouted: r.modelRouted,
      format: r.format,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      totalTokens: r.totalTokens,
      cost: Number(r.cost.toFixed(6)),
      status: r.status,
      latencyMs: r.latencyMs,
      note: r.note,
      systemPrompt: r.systemPrompt,
      userPrompt: r.userPrompt,
      errorMessage: r.errorMessage,
      createdAt: r.createdAt.toISOString(),
    });
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}

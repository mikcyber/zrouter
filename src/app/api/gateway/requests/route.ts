// Z.ROUTER — GET /api/gateway/requests
// Recent requests (live traffic feed). ?limit=20 (max 100), newest first.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

function parseLimit(raw: string | null): number {
  const n = parseInt(raw ?? "", 10);
  if (!Number.isFinite(n)) return 20;
  return Math.min(100, Math.max(1, n));
}

export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const url = new URL(req.url);
    const limit = parseLimit(url.searchParams.get("limit"));
    const rows = await db.request.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return NextResponse.json(
      rows.map((r) => ({
        id: r.id,
        time: r.createdAt.toISOString(),
        clientName: r.clientName,
        taskType: r.taskType,
        modelRequested: r.modelRequested,
        modelRouted: r.modelRouted,
        inputTokens: r.inputTokens,
        outputTokens: r.outputTokens,
        cost: Number(r.cost.toFixed(6)),
        status: r.status,
        latencyMs: r.latencyMs,
        note: r.note,
      })),
    );
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}

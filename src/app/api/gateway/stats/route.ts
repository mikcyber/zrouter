// Z.ROUTER — GET /api/gateway/stats
// Aggregate dashboard metrics for the top status bar.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

function pad2(n: number): string {
  return n < 10 ? "0" + n : String(n);
}

export async function GET() {
  try {
    await ensureSeeded();
    const now = new Date();
    const sixtySecondsAgo = new Date(now.getTime() - 60_000);

    const [total, tokenAgg, costAgg, statusGroups, rpmCount] = await Promise.all([
      db.request.count(),
      db.request.aggregate({ _sum: { totalTokens: true } }),
      db.request.aggregate({ _sum: { cost: true } }),
      db.request.groupBy({ by: ["status"], _count: { status: true } }),
      db.request.count({ where: { createdAt: { gte: sixtySecondsAgo } } }),
    ]);

    const counts: Record<string, number> = {};
    for (const g of statusGroups) counts[g.status] = g._count.status;
    const cached = counts.cached ?? 0;
    const okish = (counts.ok ?? 0) + (counts.fallback ?? 0) + cached;
    const errors = counts.error ?? 0;
    const decided = okish + errors;
    const successPct = decided > 0 ? (okish / decided) * 100 : 100;

    return NextResponse.json({
      online: true,
      requests: total,
      tokens: tokenAgg._sum.totalTokens ?? 0,
      cost: Number((costAgg._sum.cost ?? 0).toFixed(2)),
      savedPct: null,
      successPct: Number(successPct.toFixed(1)),
      rpm: rpmCount,
      cacheHitPct: total > 0 ? Number(((cached / total) * 100).toFixed(1)) : 0,
      clock: `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`,
    });
  } catch (e) {
    return NextResponse.json(
      { error: "internal", detail: String(e) },
      { status: 500 },
    );
  }
}

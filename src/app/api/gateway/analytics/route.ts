// Z.ROUTER — /api/gateway/analytics
// GET: aggregated analytics for charts — requests over time, model share, task mix, cost trends.

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  await ensureSeeded();
  try {
    const hours = Math.min(168, Math.max(1, Number(req.nextUrl.searchParams.get("hours") ?? "24")));
    const since = new Date(Date.now() - hours * 3600_000);

    const requests = await db.request.findMany({
      where: { createdAt: { gte: since } },
      orderBy: { createdAt: "asc" },
      select: {
        createdAt: true,
        modelRouted: true,
        taskType: true,
        status: true,
        cost: true,
        totalTokens: true,
        inputTokens: true,
        outputTokens: true,
        latencyMs: true,
        clientName: true,
      },
    });

    // Bucket by hour
    const buckets = new Map<string, { time: string; requests: number; tokens: number; cost: number; errors: number }>();
    const now = Date.now();
    for (let i = hours - 1; i >= 0; i--) {
      const d = new Date(now - i * 3600_000);
      const key = d.toISOString().slice(0, 13); // YYYY-MM-DDTHH
      buckets.set(key, { time: key, requests: 0, tokens: 0, cost: 0, errors: 0 });
    }
    for (const r of requests) {
      const key = r.createdAt.toISOString().slice(0, 13);
      const b = buckets.get(key);
      if (b) {
        b.requests++;
        b.tokens += r.totalTokens;
        b.cost += r.cost;
        if (r.status === "error") b.errors++;
      }
    }
    const timeSeries = Array.from(buckets.values());

    // Model share
    const modelMap = new Map<string, { model: string; requests: number; tokens: number; cost: number }>();
    for (const r of requests) {
      const name = r.modelRouted || "unknown";
      const e = modelMap.get(name) ?? { model: name, requests: 0, tokens: 0, cost: 0 };
      e.requests++;
      e.tokens += r.totalTokens;
      e.cost += r.cost;
      modelMap.set(name, e);
    }
    const modelShare = Array.from(modelMap.values()).sort((a, b) => b.requests - a.requests);

    // Task distribution
    const taskMap = new Map<string, number>();
    for (const r of requests) {
      const t = r.taskType || "general";
      taskMap.set(t, (taskMap.get(t) ?? 0) + 1);
    }
    const taskDistribution = Array.from(taskMap.entries())
      .map(([task, count]) => ({ task, count }))
      .sort((a, b) => b.count - a.count);

    // Status distribution
    const statusMap = new Map<string, number>();
    for (const r of requests) {
      statusMap.set(r.status, (statusMap.get(r.status) ?? 0) + 1);
    }
    const statusDistribution = Array.from(statusMap.entries()).map(([status, count]) => ({ status, count }));

    // Totals
    const totals = {
      requests: requests.length,
      tokens: requests.reduce((s, r) => s + r.totalTokens, 0),
      cost: +requests.reduce((s, r) => s + r.cost, 0).toFixed(4),
      avgLatency: requests.length ? Math.round(requests.reduce((s, r) => s + r.latencyMs, 0) / requests.length) : 0,
      errorRate: requests.length ? +((statusMap.get("error") ?? 0) / requests.length * 100).toFixed(1) : 0,
    };

    return NextResponse.json({
      hours,
      timeSeries,
      modelShare,
      taskDistribution,
      statusDistribution,
      totals,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

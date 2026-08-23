// Z.ROUTER — /api/gateway/clients
// GET: per-client stats aggregated from the requests table.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

export async function GET() {
  await ensureSeeded();
  try {
    const requests = await db.request.findMany({
      select: {
        clientName: true,
        totalTokens: true,
        cost: true,
        latencyMs: true,
        status: true,
        createdAt: true,
        modelRouted: true,
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });

    const map = new Map<
      string,
      {
        name: string;
        requests: number;
        tokens: number;
        cost: number;
        avgLatency: number;
        successCount: number;
        errorCount: number;
        lastActive: Date | null;
        topModel: string;
        models: Map<string, number>;
      }
    >();

    for (const r of requests) {
      const name = r.clientName || "unknown";
      const e = map.get(name) ?? {
        name,
        requests: 0,
        tokens: 0,
        cost: 0,
        avgLatency: 0,
        successCount: 0,
        errorCount: 0,
        lastActive: null,
        topModel: "",
        models: new Map<string, number>(),
      };
      e.requests++;
      e.tokens += r.totalTokens;
      e.cost += r.cost;
      e.avgLatency += r.latencyMs;
      if (r.status === "error") e.errorCount++;
      else e.successCount++;
      if (!e.lastActive || r.createdAt > e.lastActive) e.lastActive = r.createdAt;
      const m = r.modelRouted || "unknown";
      e.models.set(m, (e.models.get(m) ?? 0) + 1);
      map.set(name, e);
    }

    const clients = Array.from(map.values())
      .map((c) => {
        c.avgLatency = c.requests ? Math.round(c.avgLatency / c.requests) : 0;
        c.cost = +c.cost.toFixed(4);
        // top model
        let max = 0;
        for (const [m, n] of c.models) if (n > max) { max = n; c.topModel = m; }
        return {
          name: c.name,
          requests: c.requests,
          tokens: c.tokens,
          cost: c.cost,
          avgLatency: c.avgLatency,
          successRate: c.requests ? +(((c.requests - c.errorCount) / c.requests) * 100).toFixed(1) : 100,
          lastActive: c.lastActive?.toISOString() ?? null,
          topModel: c.topModel,
          status: c.lastActive && Date.now() - c.lastActive.getTime() < 60_000 ? "connected" : "idle",
        };
      })
      .sort((a, b) => b.requests - a.requests);

    return NextResponse.json({ clients });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

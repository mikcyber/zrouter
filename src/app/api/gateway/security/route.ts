// Z.ROUTER — /api/gateway/security
// GET: security posture summary — API keys, accounts, providers, recent failed auth, exposed-key scan.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

export async function GET() {
  await ensureSeeded();
  try {
    const oneHourAgo = new Date(Date.now() - 3600_000);
    const [apiKeys, accounts, providers, recentErrors, failedAuth] = await Promise.all([
      db.apiKey.findMany({ orderBy: { createdAt: "desc" } }),
      db.account.count(),
      db.provider.count({ where: { enabled: true } }),
      db.request.findMany({
        where: { status: "error" },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { id: true, createdAt: true, clientName: true, errorMessage: true, note: true },
      }),
      db.request.count({
        where: {
          status: "error",
          createdAt: { gte: oneHourAgo },
          OR: [
            { errorMessage: { contains: "auth" } },
            { errorMessage: { contains: "Invalid API key" } },
            { errorMessage: { contains: "Unauthorized" } },
          ],
        },
      }),
    ]);

    // Exposed-key heuristic: keys whose label contains "test" or "demo" (visual flag only)
    const exposedKeys = apiKeys.filter((k) => /test|demo|example/i.test(k.label)).length;

    return NextResponse.json({
      apiKeys: apiKeys.map((k) => ({
        id: k.id,
        label: k.label,
        keyPrefix: k.keyPrefix,
        allowedModels: k.allowedModels,
        dailyCostCap: k.dailyCostCap,
        ipAllowlist: k.ipAllowlist,
        enabled: k.enabled,
        lastUsedAt: k.lastUsedAt,
        createdAt: k.createdAt,
      })),
      accountsCount: accounts,
      providersCount: providers,
      exposedKeys,
      failedAuthLastHour: failedAuth,
      recentErrors: recentErrors.map((r) => ({
        id: r.id,
        time: r.createdAt.toISOString(),
        client: r.clientName,
        error: r.errorMessage,
        note: r.note,
      })),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

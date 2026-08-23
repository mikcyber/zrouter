// Z.ROUTER — GET /api/v1/models
// Returns available models in OpenAI format so clients can list models.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

export async function GET() {
  await ensureSeeded();
  const models = await db.modelDef.findMany({
    where: { enabled: true, provider: { enabled: true } },
    include: { provider: true },
  });
  return NextResponse.json({
    object: "list",
    data: models.map((m) => ({
      id: m.name,
      object: "model",
      created: Math.floor(m.createdAt.getTime() / 1000),
      owned_by: m.provider.name,
    })),
  });
}

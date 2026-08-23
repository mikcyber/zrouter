// Z.ROUTER — /api/gateway/backup/export
// GET: download a JSON snapshot of all gateway config (providers, accounts, models, profiles, settings).
// API keys and account credentials are EXCLUDED from the export for safety.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";

export const runtime = "nodejs";

export async function GET() {
  await ensureSeeded();
  try {
    const [providers, accounts, models, profiles, settings] = await Promise.all([
      db.provider.findMany({ orderBy: { createdAt: "asc" } }),
      db.account.findMany({ orderBy: { createdAt: "asc" } }),
      db.modelDef.findMany({ orderBy: { createdAt: "asc" } }),
      db.profile.findMany({ orderBy: { createdAt: "asc" } }),
      db.setting.findMany(),
    ]);

    const snapshot = {
      version: 1,
      exportedAt: new Date().toISOString(),
      // credentials deliberately excluded — user must re-enter API keys after import
      providers: providers.map((p) => ({ name: p.name, kind: p.kind, baseUrl: p.baseUrl, enabled: p.enabled })),
      accounts: accounts.map((a) => ({
        providerName: providers.find((p) => p.id === a.providerId)?.name ?? "",
        label: a.label,
        // apiKey intentionally omitted
        quotaLimit: a.quotaLimit,
        enabled: a.enabled,
      })),
      models: models.map((m) => ({
        providerName: providers.find((p) => p.id === m.providerId)?.name ?? "",
        name: m.name,
        alias: m.alias,
        contextLen: m.contextLen,
        inputPrice: m.inputPrice,
        outputPrice: m.outputPrice,
        enabled: m.enabled,
      })),
      profiles: profiles.map((p) => ({
        name: p.name,
        description: p.description,
        mode: p.mode,
        chain: JSON.parse(p.chain),
        active: p.active,
      })),
      settings: settings.map((s) => ({ key: s.key, value: s.value })),
    };

    const filename = `z.router-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
    return new NextResponse(JSON.stringify(snapshot, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

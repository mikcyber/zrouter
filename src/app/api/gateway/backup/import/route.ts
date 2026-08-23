// Z.ROUTER — /api/gateway/backup/import
// POST: import a JSON snapshot. Merges config (providers/accounts/models/profiles/settings).
// Does NOT import API keys — user must re-enter credentials after import.

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/gateway/seed";
import { logger } from "@/lib/gateway/logger";

export const runtime = "nodejs";

interface Snapshot {
  version?: number;
  providers?: { name: string; kind: string; baseUrl?: string | null; enabled: boolean }[];
  accounts?: { providerName: string; label: string; quotaLimit: number; enabled: boolean }[];
  models?: {
    providerName: string;
    name: string;
    alias?: string | null;
    contextLen: number;
    inputPrice: number;
    outputPrice: number;
    enabled: boolean;
  }[];
  profiles?: { name: string; description: string; mode: string; chain: string[]; active: boolean }[];
  settings?: { key: string; value: string }[];
}

export async function POST(req: NextRequest) {
  await ensureSeeded();
  try {
    const body = (await req.json()) as Snapshot;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid snapshot body" }, { status: 400 });
    }

    const counts = { providers: 0, accounts: 0, models: 0, profiles: 0, settings: 0 };

    // Providers (upsert by name)
    const providerMap = new Map<string, string>(); // name -> id
    for (const p of body.providers ?? []) {
      const created = await db.provider.upsert({
        where: { name: p.name },
        update: { kind: p.kind as any, baseUrl: p.baseUrl ?? null, enabled: p.enabled },
        create: {
          name: p.name,
          kind: p.kind as any,
          baseUrl: p.baseUrl ?? null,
          enabled: p.enabled,
        },
      });
      providerMap.set(p.name, created.id);
      counts.providers++;
    }

    // Models (upsert by providerId+name)
    for (const m of body.models ?? []) {
      const providerId = providerMap.get(m.providerName);
      if (!providerId) continue;
      await db.modelDef.upsert({
        where: { providerId_name: { providerId, name: m.name } },
        update: {
          alias: m.alias ?? null,
          contextLen: m.contextLen,
          inputPrice: m.inputPrice,
          outputPrice: m.outputPrice,
          enabled: m.enabled,
        },
        create: {
          providerId,
          name: m.name,
          alias: m.alias ?? null,
          contextLen: m.contextLen,
          inputPrice: m.inputPrice,
          outputPrice: m.outputPrice,
          enabled: m.enabled,
        },
      });
      counts.models++;
    }

    // Accounts (upsert by providerId+label; apiKey left blank — user must re-enter)
    for (const a of body.accounts ?? []) {
      const providerId = providerMap.get(a.providerName);
      if (!providerId) continue;
      const existing = await db.account.findFirst({
        where: { providerId, label: a.label },
      });
      if (existing) {
        await db.account.update({
          where: { id: existing.id },
          data: { quotaLimit: a.quotaLimit, enabled: a.enabled },
        });
      } else {
        await db.account.create({
          data: {
            providerId,
            label: a.label,
            apiKey: "", // user must re-enter
            quotaLimit: a.quotaLimit,
            enabled: a.enabled,
          },
        });
      }
      counts.accounts++;
    }

    // Profiles (upsert by name)
    for (const p of body.profiles ?? []) {
      // resolve chain model names → ids
      const chainIds: string[] = [];
      for (const modelName of p.chain ?? []) {
        const model = await db.modelDef.findFirst({ where: { name: modelName } });
        if (model) chainIds.push(model.id);
      }
      await db.profile.upsert({
        where: { name: p.name },
        update: {
          description: p.description,
          mode: p.mode as any,
          chain: JSON.stringify(chainIds),
        },
        create: {
          name: p.name,
          description: p.description,
          mode: p.mode as any,
          chain: JSON.stringify(chainIds),
          active: false, // never auto-activate on import
        },
      });
      counts.profiles++;
    }

    // Settings
    for (const s of body.settings ?? []) {
      await db.setting.upsert({
        where: { key: s.key },
        update: { value: s.value },
        create: { key: s.key, value: s.value },
      });
      counts.settings++;
    }

    logger.info("System", `Backup imported: ${JSON.stringify(counts)}`);
    return NextResponse.json({
      ok: true,
      imported: counts,
      note: "API keys were not imported — re-enter credentials for each account in Settings.",
    });
  } catch (e: any) {
    logger.error("System", `Backup import failed: ${e.message}`);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

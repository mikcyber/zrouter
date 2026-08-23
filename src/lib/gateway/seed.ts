// Z.ROUTER — Gateway seeding & helpers
// Ensures a default ZAI provider + model + profile exist on first run.

import { db } from "@/lib/db";
import { createHash, randomBytes } from "crypto";

// Run once on first API hit; idempotent.
let seeded = false;
export async function ensureSeeded() {
  if (seeded) return;
  seeded = true;
  try {
    // ZAI built-in provider
    const zaiProvider = await db.provider.upsert({
      where: { name: "ZAI Built-in" },
      update: {},
      create: {
        name: "ZAI Built-in",
        kind: "zai",
        baseUrl: null,
        enabled: true,
      },
    });
    await db.modelDef.upsert({
      where: { providerId_name: { providerId: zaiProvider.id, name: "zai-glm-4.6" } },
      update: {},
      create: {
        providerId: zaiProvider.id,
        name: "zai-glm-4.6",
        alias: "GLM-4.6 (free, built-in)",
        contextLen: 128000,
        inputPrice: 0,
        outputPrice: 0,
        enabled: true,
      },
    });

    // OpenAI-compatible (disabled by default, user adds key)
    const openaiProvider = await db.provider.upsert({
      where: { name: "OpenAI" },
      update: {},
      create: {
        name: "OpenAI",
        kind: "openai-compatible",
        baseUrl: "https://api.openai.com/v1",
        enabled: true,
      },
    });
    await db.modelDef.upsert({
      where: { providerId_name: { providerId: openaiProvider.id, name: "gpt-4o" } },
      update: {},
      create: {
        providerId: openaiProvider.id,
        name: "gpt-4o",
        alias: "GPT-4o",
        contextLen: 128000,
        inputPrice: 2.5,
        outputPrice: 10,
        enabled: true,
      },
    });

    // Anthropic
    const anthropicProvider = await db.provider.upsert({
      where: { name: "Anthropic" },
      update: {},
      create: {
        name: "Anthropic",
        kind: "anthropic-compatible",
        baseUrl: "https://api.anthropic.com/v1",
        enabled: true,
      },
    });
    await db.modelDef.upsert({
      where: { providerId_name: { providerId: anthropicProvider.id, name: "claude-sonnet-4-20250514" } },
      update: {},
      create: {
        providerId: anthropicProvider.id,
        name: "claude-sonnet-4-20250514",
        alias: "Claude Sonnet 4",
        contextLen: 200000,
        inputPrice: 3,
        outputPrice: 15,
        enabled: true,
      },
    });

    // Default profile using ZAI built-in (works out of box)
    const zaiModel = await db.modelDef.findFirst({
      where: { providerId: zaiProvider.id, name: "zai-glm-4.6" },
    });
    if (zaiModel) {
      const existingActive = await db.profile.findFirst({ where: { active: true } });
      if (!existingActive) {
        await db.profile.create({
          data: {
            name: "default",
            description: "Built-in ZAI model — works out of the box, no API key needed",
            mode: "balanced",
            chain: JSON.stringify([zaiModel.id]),
            active: true,
          },
        });
      }
    }
  } catch (e) {
    console.error("[gateway] seed failed:", e);
  }
}

// ---------- API key helpers ----------

export function hashKey(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function generateApiKey(): { raw: string; hash: string; prefix: string } {
  const raw = `sk-zr-${randomBytes(24).toString("hex")}`;
  return { raw, hash: hashKey(raw), prefix: raw.slice(0, 14) + "…" };
}

// Placeholder values that clients send when no real key is needed (local/dev mode).
// If any of these is sent AND no API keys exist in DB, treat as local anonymous.
const LOCAL_PLACEHOLDERS = new Set([
  "any-string",
  "any",
  "local",
  "test",
  "test-local",
  "sk-anything",
  "none",
  "",
]);

export async function authenticateApiKey(authHeader: string | null): Promise<{
  ok: boolean;
  apiKeyId?: string;
  clientName?: string;
  error?: string;
}> {
  // No auth header at all → local anonymous mode
  if (!authHeader) {
    return { ok: true, clientName: "local" };
  }

  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const raw = match ? match[1].trim() : authHeader.trim();

  // Placeholder / dummy values → local mode (unless real keys exist in DB)
  if (LOCAL_PLACEHOLDERS.has(raw.toLowerCase())) {
    const keyCount = await db.apiKey.count();
    if (keyCount === 0) return { ok: true, clientName: "local" };
    // keys exist → must provide a real one
    return { ok: false, error: "Invalid API key (placeholder rejected — real keys exist)" };
  }

  const hash = hashKey(raw);
  const key = await db.apiKey.findUnique({ where: { keyHash: hash } });
  if (!key) return { ok: false, error: "Invalid API key" };
  if (!key.enabled) return { ok: false, error: "API key disabled" };

  // touch lastUsedAt (fire and forget)
  db.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } }).catch(() => {});

  return { ok: true, apiKeyId: key.id, clientName: key.label };
}

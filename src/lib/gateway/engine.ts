// Z.ROUTER — Routing engine
// Picks model+account per active profile, walks the fallback chain, logs to DB.

import { db } from "@/lib/db";
import { callProvider, streamProvider, type StreamChunk } from "./adapters";
import { logger } from "./logger";
import { pickAccount } from "./load-balancer";
import { compressMessages } from "./rtk";
import { classifyTask } from "./task-classifier";
import {
  type ChatRequest,
  type ChatResponse,
  type RouteAttempt,
  type RouteResult,
  type ProviderConfig,
  type AccountConfig,
  type ModelDefConfig,
  estimateInputTokens,
} from "./types";

// ---------- Loaders ----------

export async function getActiveProfile() {
  const p = await db.profile.findFirst({ where: { active: true } });
  if (p) return p;
  // fall back to first profile, or create a default
  const first = await db.profile.findFirst({ orderBy: { createdAt: "asc" } });
  if (first) return first;
  return null;
}

export async function resolveChain(profileId: string | null | undefined, skipModelIds: Set<string> = new Set()): Promise<
  { model: ModelDefConfig; provider: ProviderConfig; account: AccountConfig | null }[]
> {
  if (!profileId) return [];
  const profile = await db.profile.findUnique({ where: { id: profileId } });
  if (!profile) return [];
  let chainIds: string[] = [];
  try {
    chainIds = JSON.parse(profile.chain);
  } catch {
    chainIds = [];
  }
  if (!Array.isArray(chainIds) || chainIds.length === 0) return [];

  const out: { model: ModelDefConfig; provider: ProviderConfig; account: AccountConfig | null }[] = [];
  for (const modelId of chainIds) {
    if (skipModelIds.has(modelId)) continue; // already resolved above — don't double-pick
    const model = await db.modelDef.findUnique({ where: { id: modelId }, include: { provider: true } });
    if (!model || !model.enabled || !model.provider?.enabled) continue;
    const accounts = await db.account.findMany({
      where: { providerId: model.providerId, enabled: true },
      orderBy: { createdAt: "asc" },
    });
    const picked = await pickAccount(accounts.map(toAccountConfig), {
      providerId: model.providerId,
      modelCostPer1M: model.inputPrice,
    });
    out.push({
      model: toModelConfig(model),
      provider: toProviderConfig(model.provider),
      account: picked,
    });
  }
  return out;
}

// If client requests a specific model, find it directly (bypass profile)
export async function resolveDirectModel(modelName: string, clientKey?: string) {
  const model = await db.modelDef.findFirst({
    where: { name: modelName, enabled: true },
    include: { provider: true },
  });
  if (!model || !model.provider?.enabled) return null;
  const accounts = await db.account.findMany({
    where: { providerId: model.providerId, enabled: true },
    orderBy: { createdAt: "asc" },
  });
  const accountCfgs = accounts.map(toAccountConfig);
  const picked = await pickAccount(accountCfgs, {
    providerId: model.providerId,
    clientKey,
    modelCostPer1M: model.inputPrice,
  });
  return {
    model: toModelConfig(model),
    provider: toProviderConfig(model.provider),
    account: picked,
  };
}

// ---------- Circuit breaker (DB-backed, survives restart) ----------
// Tracks consecutive failures per account in the Setting table so circuit
// state persists across server restarts. In-memory cache with 2s TTL avoids
// hitting the DB on every request.

const FAILURE_THRESHOLD = 3;
const COOLDOWN_MS = 60_000;
const cbCache = new Map<string, { failures: number; openUntil: number; ts: number }>();
const CB_CACHE_TTL = 2000;

async function getCBState(accountId: string): Promise<{ failures: number; openUntil: number }> {
  const cached = cbCache.get(accountId);
  if (cached && Date.now() - cached.ts < CB_CACHE_TTL) {
    return { failures: cached.failures, openUntil: cached.openUntil };
  }
  const fRow = await db.setting.findUnique({ where: { key: `cb.failure.${accountId}` } });
  const oRow = await db.setting.findUnique({ where: { key: `cb.openUntil.${accountId}` } });
  const failures = fRow ? Number(fRow.value) || 0 : 0;
  const openUntil = oRow ? Number(oRow.value) || 0 : 0;
  cbCache.set(accountId, { failures, openUntil, ts: Date.now() });
  return { failures, openUntil };
}

async function setCBState(accountId: string, failures: number, openUntil: number) {
  await db.setting.upsert({ where: { key: `cb.failure.${accountId}` }, update: { value: String(failures) }, create: { key: `cb.failure.${accountId}`, value: String(failures) } });
  await db.setting.upsert({ where: { key: `cb.openUntil.${accountId}` }, update: { value: String(openUntil) }, create: { key: `cb.openUntil.${accountId}`, value: String(openUntil) } });
  cbCache.set(accountId, { failures, openUntil, ts: Date.now() });
}

async function isAccountOpen(accountId: string): Promise<boolean> {
  const { openUntil, failures } = await getCBState(accountId);
  if (openUntil && openUntil > Date.now()) return true;
  if (openUntil && openUntil <= Date.now()) {
    // cooldown elapsed — half-open: allow a trial, reset state
    await setCBState(accountId, 0, 0);
    return false;
  }
  return false;
}

async function recordSuccess(accountId: string | null) {
  if (!accountId) return;
  const { openUntil } = await getCBState(accountId);
  if (openUntil > 0 || (cbCache.get(accountId)?.failures ?? 0) > 0) {
    await setCBState(accountId, 0, 0);
  }
}

async function recordFailure(accountId: string | null) {
  if (!accountId) return;
  const { failures } = await getCBState(accountId);
  const n = failures + 1;
  if (n >= FAILURE_THRESHOLD) {
    await setCBState(accountId, n, Date.now() + COOLDOWN_MS);
    logger.warn("Provider", `Circuit breaker OPENED for account ${accountId} after ${n} failures — cooldown ${COOLDOWN_MS / 1000}s`);
  } else {
    await setCBState(accountId, n, 0);
  }
}

// ---------- Main route ----------

export async function route(req: ChatRequest): Promise<RouteResult> {
  const attempts: RouteAttempt[] = [];
  const inputTokens = estimateInputTokens(req.messages);

  // 0. RTK compression — compress messages before routing
  const compression = compressMessages(req.messages);
  if (compression.savedTokens > 0) {
    req = { ...req, messages: compression.messages };
  }

  // 0b. Task classification — tag the request for logging + routing hints
  const classification = classifyTask(req.messages);
  (req as any).__gw = { ...(req as any).__gw, taskType: classification.task };

  logger.info("Router", `Task classified: ${classification.task} (${classification.confidence * 100}%) — ${classification.reason}`);

  // 1. If client requested a specific model, try it first.
  let chain: { model: ModelDefConfig; provider: ProviderConfig; account: AccountConfig | null }[] = [];
  const clientKey = req.__gw?.clientName ?? req.__gw?.apiKeyId ?? "anonymous";
  if (req.model) {
    const direct = await resolveDirectModel(req.model, clientKey);
    if (direct) chain.push(direct);
  }

  // 2. Append the active profile fallback chain — skip models already resolved
  //    above (avoids double-calling pickAccount which would advance the RR cursor twice).
  const profile = await getActiveProfile();
  if (profile) {
    const skipIds = new Set(chain.map((c) => c.model.id));
    const profileChain = await resolveChain(profile.id, skipIds);
    for (const c of profileChain) chain.push(c);
  }

  // 3. Last resort: any enabled model with an account.
  if (chain.length === 0) {
    const models = await db.modelDef.findMany({
      where: { enabled: true, provider: { enabled: true } },
      include: { provider: true },
    });
    for (const m of models) {
      const accounts = await db.account.findMany({
        where: { providerId: m.providerId, enabled: true },
        orderBy: { createdAt: "asc" },
      });
      const picked = await pickAccount(accounts.map(toAccountConfig), {
        providerId: m.providerId,
        clientKey,
        modelCostPer1M: m.inputPrice,
      });
      chain.push({
        model: toModelConfig(m),
        provider: toProviderConfig(m.provider),
        account: picked,
      });
    }
  }

  if (chain.length === 0) {
    logger.error("Router", "No providers configured — request rejected");
    return {
      ok: false,
      error: "No providers configured. Add a provider + account in Settings, then try again.",
      status: "error",
      attempts: [],
    };
  }

  logger.info("Router", `Routing request for client=${req.__gw?.clientName ?? "unknown"} model=${req.model ?? "auto"} chain=${chain.length}`);

  let lastError = "";
  let primarySucceeded = false;

  for (let i = 0; i < chain.length; i++) {
    const { model, provider, account } = chain[i];
    const attemptStart = Date.now();

    // ZAI provider doesn't need an account; others do.
    if (provider.kind !== "zai" && !account) {
      logger.warn("Provider", `Skipping ${model.name} (${provider.name}) — no account configured`);
      attempts.push({
        modelDefId: model.id,
        modelName: model.name,
        providerName: provider.name,
        ok: false,
        latencyMs: 0,
        error: "no account configured",
      });
      continue;
    }

    if (account && await isAccountOpen(account.id)) {
      logger.warn("Provider", `Skipping ${model.name} — circuit breaker open for account ${account.label}`);
      attempts.push({
        modelDefId: model.id,
        modelName: model.name,
        providerName: provider.name,
        accountId: account.id,
        accountLabel: account.label,
        ok: false,
        latencyMs: 0,
        error: "circuit open",
      });
      continue;
    }

    try {
      const response: ChatResponse = await callProvider(req, { provider, account: account!, model });
      if (account) await recordSuccess(account.id);
      attempts.push({
        modelDefId: model.id,
        modelName: model.name,
        providerName: provider.name,
        accountId: account?.id,
        accountLabel: account?.label,
        ok: true,
        latencyMs: response.latencyMs,
        inputTokens: response.inputTokens,
        outputTokens: response.outputTokens,
      });
      primarySucceeded = i === 0;
      logger.info(
        "Provider",
        `${primarySucceeded ? "Routed" : "Fallback"} → ${model.name} (${provider.name})${account ? ` via ${account.label}` : ""} ${response.latencyMs}ms ${response.totalTokens}tok`,
      );
      return {
        ok: true,
        response,
        status: primarySucceeded ? "ok" : "fallback",
        attempts,
        taskType: classification.task,
        compression: { originalTokens: compression.originalTokens, compressedTokens: compression.compressedTokens, savedTokens: compression.savedTokens, savingsPct: compression.savingsPct, techniques: compression.techniques },
      };
    } catch (err: any) {
      if (account) await recordFailure(account.id);
      const msg = err?.message ?? String(err);
      lastError = msg;
      logger.error("Provider", `${model.name} (${provider.name})${account ? ` via ${account.label}` : ""} failed: ${msg.slice(0, 120)}`);
      attempts.push({
        modelDefId: model.id,
        modelName: model.name,
        providerName: provider.name,
        accountId: account?.id,
        accountLabel: account?.label,
        ok: false,
        latencyMs: Date.now() - attemptStart,
        error: msg,
      });
      // continue to next in chain
    }
  }

  return {
    ok: false,
    error: lastError || "All providers failed",
    status: "error",
    attempts,
  };
}

// ---------- Logging ----------

export async function logRequest(params: {
  apiKeyId?: string | null;
  accountId?: string | null;
  profileId?: string | null;
  clientName: string;
  taskType?: string;
  modelRequested: string;
  modelRouted: string;
  format: "openai" | "anthropic";
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
  status: "ok" | "fallback" | "cached" | "error";
  latencyMs: number;
  errorMessage?: string;
  note?: string;
  systemPrompt?: string;
  userPrompt?: string;
}) {
  try {
    await db.request.create({ data: params });
  } catch (e) {
    // logging must never break a response
    console.error("[gateway] failed to log request:", e);
  }
}

// ---------- Config mappers ----------

function toProviderConfig(p: any): ProviderConfig {
  return { id: p.id, name: p.name, kind: p.kind, baseUrl: p.baseUrl, enabled: p.enabled };
}
function toAccountConfig(a: any): AccountConfig {
  return { id: a.id, providerId: a.providerId, label: a.label, apiKey: a.apiKey, quotaLimit: a.quotaLimit, enabled: a.enabled };
}
function toModelConfig(m: any): ModelDefConfig {
  return {
    id: m.id,
    providerId: m.providerId,
    name: m.name,
    alias: m.alias,
    contextLen: m.contextLen,
    inputPrice: m.inputPrice,
    outputPrice: m.outputPrice,
    enabled: m.enabled,
  };
}

// ---------- Streaming route ----------
// Like route() but yields chunks as they arrive from the provider. Logs the
// full accumulated response + token estimate when done.

export interface StreamRouteResult {
  ok: boolean;
  model?: string;
  provider?: string;
  accountLabel?: string;
  status: "ok" | "fallback" | "error";
  error?: string;
  attempts: RouteAttempt[];
  totalContent: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export async function routeStream(
  req: ChatRequest,
  onChunk: (chunk: StreamChunk) => void,
): Promise<StreamRouteResult> {
  const attempts: RouteAttempt[] = [];
  const inputTokens = estimateInputTokens(req.messages);
  const start = Date.now();
  const clientKey = req.__gw?.clientName ?? req.__gw?.apiKeyId ?? "anonymous";

  // Build chain (same logic as route())
  const chain: { model: ModelDefConfig; provider: ProviderConfig; account: AccountConfig | null }[] = [];
  if (req.model) {
    const direct = await resolveDirectModel(req.model, clientKey);
    if (direct) chain.push(direct);
  }
  const profile = await getActiveProfile();
  if (profile) {
    const skipIds = new Set(chain.map((c) => c.model.id));
    const profileChain = await resolveChain(profile.id, skipIds);
    for (const c of profileChain) chain.push(c);
  }
  if (chain.length === 0) {
    const models = await db.modelDef.findMany({
      where: { enabled: true, provider: { enabled: true } },
      include: { provider: true },
    });
    for (const m of models) {
      const accounts = await db.account.findMany({
        where: { providerId: m.providerId, enabled: true },
        orderBy: { createdAt: "asc" },
      });
      const picked = await pickAccount(accounts.map(toAccountConfig), {
        providerId: m.providerId,
        clientKey,
        modelCostPer1M: m.inputPrice,
      });
      chain.push({ model: toModelConfig(m), provider: toProviderConfig(m.provider), account: picked });
    }
  }

  if (chain.length === 0) {
    return { ok: false, status: "error", error: "No providers configured", attempts, totalContent: "", inputTokens, outputTokens: 0, latencyMs: 0 };
  }

  let totalContent = "";
  let primarySucceeded = false;

  for (let i = 0; i < chain.length; i++) {
    const { model, provider, account } = chain[i];
    if (provider.kind !== "zai" && !account) {
      attempts.push({ modelDefId: model.id, modelName: model.name, providerName: provider.name, ok: false, latencyMs: 0, error: "no account configured" });
      continue;
    }
    if (account && await isAccountOpen(account.id)) {
      attempts.push({ modelDefId: model.id, modelName: model.name, providerName: provider.name, accountId: account.id, accountLabel: account.label, ok: false, latencyMs: 0, error: "circuit open" });
      continue;
    }

    try {
      let outputTokens = 0;
      for await (const chunk of streamProvider(req, { provider, account: account!, model })) {
        if (chunk.delta) {
          totalContent += chunk.delta;
          outputTokens += Math.ceil(chunk.delta.length / 4); // rough estimate
          onChunk(chunk);
        }
        if (chunk.done) break;
      }
      if (account) await recordSuccess(account.id);
      attempts.push({ modelDefId: model.id, modelName: model.name, providerName: provider.name, accountId: account?.id, accountLabel: account?.label, ok: true, latencyMs: Date.now() - start, inputTokens, outputTokens });
      primarySucceeded = i === 0;
      logger.info("Provider", `${primarySucceeded ? "Streamed" : "Streamed (fallback)"} → ${model.name} (${provider.name})${account ? ` via ${account.label}` : ""} ${outputTokens}tok`);
      return {
        ok: true,
        model: model.name,
        provider: provider.name,
        accountLabel: account?.label,
        status: primarySucceeded ? "ok" : "fallback",
        attempts,
        totalContent,
        inputTokens,
        outputTokens,
        latencyMs: Date.now() - start,
      };
    } catch (err: any) {
      if (account) await recordFailure(account.id);
      const msg = err?.message ?? String(err);
      logger.error("Provider", `Stream ${model.name} (${provider.name}) failed: ${msg.slice(0, 120)}`);
      attempts.push({ modelDefId: model.id, modelName: model.name, providerName: provider.name, accountId: account?.id, accountLabel: account?.label, ok: false, latencyMs: Date.now() - start, error: msg });
      // continue to next in chain
    }
  }

  return { ok: false, status: "error", error: "All providers failed", attempts, totalContent, inputTokens, outputTokens: 0, latencyMs: Date.now() - start };
}

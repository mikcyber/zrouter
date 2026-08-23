// Z.ROUTER — Load Balancer
// Implements 7 multi-account distribution algorithms.
// Reads config from the Setting table (set via the Load Balancer UI page).

import { db } from "@/lib/db";
import type { AccountConfig } from "./types";
import { logger } from "./logger";

export type Algorithm =
  | "round-robin"
  | "weighted"
  | "least-latency"
  | "least-cost"
  | "least-token"
  | "highest-quota"
  | "adaptive";

export const ALGORITHMS: { id: Algorithm; label: string; desc: string }[] = [
  { id: "round-robin", label: "Round Robin", desc: "Cycle through accounts in order" },
  { id: "weighted", label: "Weighted Round Robin", desc: "Distribute by per-account weight" },
  { id: "least-latency", label: "Least Latency", desc: "Pick the account with lowest avg latency" },
  { id: "least-cost", label: "Least Cost", desc: "Pick the account whose model is cheapest" },
  { id: "least-token", label: "Least Token Usage", desc: "Pick the account that used fewest tokens recently" },
  { id: "highest-quota", label: "Highest Remaining Quota", desc: "Pick the account with most quota left" },
  { id: "adaptive", label: "Adaptive", desc: "Blend latency + quota + error rate" },
];

// ---------- State (DB-backed for dev-mode durability) ----------
// In Next.js dev mode, in-memory module state resets on HMR. We persist
// round-robin cursors and sticky sessions to the Setting table so the load
// balancer works identically in dev and production.

async function getRRCursor(providerId: string): Promise<number> {
  const row = await db.setting.findUnique({ where: { key: `loadbalancer.rr.${providerId}` } });
  return row ? Number(row.value) || 0 : 0;
}

async function setRRCursor(providerId: string, idx: number): Promise<void> {
  await db.setting.upsert({
    where: { key: `loadbalancer.rr.${providerId}` },
    update: { value: String(idx) },
    create: { key: `loadbalancer.rr.${providerId}`, value: String(idx) },
  });
}

async function getSticky(clientKey: string): Promise<string | null> {
  const row = await db.setting.findUnique({ where: { key: `loadbalancer.sticky.${clientKey}` } });
  return row?.value ?? null;
}

async function setSticky(clientKey: string, accountId: string): Promise<void> {
  await db.setting.upsert({
    where: { key: `loadbalancer.sticky.${clientKey}` },
    update: { value: accountId },
    create: { key: `loadbalancer.sticky.${clientKey}`, value: accountId },
  });
}

// ---------- Config loader (cached for 5s) ----------

interface LBConfig {
  algorithm: Algorithm;
  sticky: boolean;
  weights: Map<string, number>; // accountId -> weight (0-100)
}

let configCache: { data: LBConfig; ts: number } | null = null;
const CONFIG_TTL = 5000;

export async function loadConfig(): Promise<LBConfig> {
  if (configCache && Date.now() - configCache.ts < CONFIG_TTL) return configCache.data;
  const settings = await db.setting.findMany();
  const map = new Map(settings.map((s) => [s.key, s.value]));
  const algorithm = (map.get("loadbalancer.algorithm") as Algorithm) ?? "round-robin";
  const sticky = (map.get("loadbalancer.sticky") ?? "false") === "true";
  const weights = new Map<string, number>();
  for (const s of settings) {
    if (s.key.startsWith("loadbalancer.weight.")) {
      weights.set(s.key.slice("loadbalancer.weight.".length), Number(s.value) || 0);
    }
  }
  const data = { algorithm, sticky, weights };
  configCache = { data, ts: Date.now() };
  return data;
}

// ---------- Metrics (per-account, from DB) ----------

interface AccountMetrics {
  accountId: string;
  avgLatency: number;
  recentTokens: number;
  recentCost: number;
  errorRate: number;
  requestCount: number;
}

async function getMetrics(accountIds: string[]): Promise<Map<string, AccountMetrics>> {
  const out = new Map<string, AccountMetrics>();
  if (accountIds.length === 0) return out;
  const since = new Date(Date.now() - 3600_000); // last hour
  for (const id of accountIds) {
    const reqs = await db.request.findMany({
      where: { accountId: id, createdAt: { gte: since } },
      select: { latencyMs: true, totalTokens: true, cost: true, status: true },
      take: 50,
      orderBy: { createdAt: "desc" },
    });
    const count = reqs.length;
    const okReqs = reqs.filter((r) => r.status !== "error");
    out.set(id, {
      accountId: id,
      avgLatency: okReqs.length ? Math.round(okReqs.reduce((s, r) => s + r.latencyMs, 0) / okReqs.length) : 0,
      recentTokens: reqs.reduce((s, r) => s + r.totalTokens, 0),
      recentCost: reqs.reduce((s, r) => s + r.cost, 0),
      errorRate: count ? (count - okReqs.length) / count : 0,
      requestCount: count,
    });
  }
  return out;
}

// Quota remaining (approximate): quotaLimit - recentCost (last 30 days)
async function getQuotaRemaining(accountId: string, quotaLimit: number): Promise<number> {
  if (quotaLimit <= 0) return 100; // unlimited → always 100%
  const since = new Date(Date.now() - 30 * 24 * 3600_000);
  const spent = await db.request.aggregate({
    where: { accountId, createdAt: { gte: since } },
    _sum: { cost: true },
  });
  const used = spent._sum.cost ?? 0;
  return Math.max(0, Math.min(100, ((quotaLimit - used) / quotaLimit) * 100));
}

// ---------- Selector ----------

/**
 * Given a list of candidate accounts for a provider, pick one according to the
 * configured algorithm. Returns null if no candidates.
 */
export async function pickAccount(
  accounts: AccountConfig[],
  opts: { providerId: string; clientKey?: string; modelCostPer1M?: number },
): Promise<AccountConfig | null> {
  if (accounts.length === 0) return null;
  if (accounts.length === 1) return accounts[0];

  const config = await loadConfig();

  // Sticky session: if this client used an account before and it's still a candidate, reuse it
  if (config.sticky && opts.clientKey) {
    const stuckId = await getSticky(opts.clientKey);
    if (stuckId) {
      const found = accounts.find((a) => a.id === stuckId);
      if (found) return found;
    }
  }

  const ids = accounts.map((a) => a.id);
  const metrics = await getMetrics(ids);
  let chosen: AccountConfig | null = null;

  switch (config.algorithm) {
    case "round-robin": {
      const cur = await getRRCursor(opts.providerId);
      const idx = cur % accounts.length;
      chosen = accounts[idx];
      await setRRCursor(opts.providerId, (idx + 1) % accounts.length);
      break;
    }

    case "weighted": {
      // Build a weighted list: each account appears `weight` times (min 1)
      const weighted: AccountConfig[] = [];
      for (const a of accounts) {
        const w = Math.max(1, config.weights.get(a.id) ?? 50);
        for (let i = 0; i < w; i++) weighted.push(a);
      }
      chosen = weighted[Math.floor(Math.random() * weighted.length)];
      break;
    }

    case "least-latency": {
      let best = accounts[0];
      let bestLat = Infinity;
      for (const a of accounts) {
        const m = metrics.get(a.id);
        const lat = m?.avgLatency ?? 0;
        // 0 latency = no history → treat as best (give new accounts a chance)
        const score = lat === 0 ? 1 : lat;
        if (score < bestLat) {
          bestLat = score;
          best = a;
        }
      }
      chosen = best;
      break;
    }

    case "least-cost": {
      // cost is per-model, not per-account; but if accounts span providers with
      // different pricing, pick the one whose provider has the cheapest model.
      // Here we approximate by picking the account whose recent avg cost-per-token is lowest.
      let best = accounts[0];
      let bestCost = Infinity;
      for (const a of accounts) {
        const m = metrics.get(a.id);
        const costPerTok = m && m.recentTokens > 0 ? m.recentCost / m.recentTokens : 0;
        if (costPerTok < bestCost) {
          bestCost = costPerTok;
          best = a;
        }
      }
      chosen = best;
      break;
    }

    case "least-token": {
      let best = accounts[0];
      let bestTok = Infinity;
      for (const a of accounts) {
        const m = metrics.get(a.id);
        const tok = m?.recentTokens ?? 0;
        if (tok < bestTok) {
          bestTok = tok;
          best = a;
        }
      }
      chosen = best;
      break;
    }

    case "highest-quota": {
      let best = accounts[0];
      let bestQuota = -1;
      for (const a of accounts) {
        const q = await getQuotaRemaining(a.id, a.quotaLimit);
        if (q > bestQuota) {
          bestQuota = q;
          best = a;
        }
      }
      chosen = best;
      break;
    }

    case "adaptive": {
      // blend: 40% latency, 40% quota, 20% error rate — pick highest score
      let best = accounts[0];
      let bestScore = -Infinity;
      for (const a of accounts) {
        const m = metrics.get(a.id);
        const lat = m?.avgLatency ?? 100;
        const latScore = lat === 0 ? 100 : Math.max(0, 100 - lat / 10); // 1000ms → 0
        const quota = await getQuotaRemaining(a.id, a.quotaLimit);
        const errScore = (1 - (m?.errorRate ?? 0)) * 100;
        const score = latScore * 0.4 + quota * 0.4 + errScore * 0.2;
        if (score > bestScore) {
          bestScore = score;
          best = a;
        }
      }
      chosen = best;
      break;
    }

    default:
      chosen = accounts[0];
  }

  // record sticky
  if (config.sticky && opts.clientKey && chosen) {
    await setSticky(opts.clientKey, chosen.id);
  }

  logger.debug("Provider", `LB [${config.algorithm}] picked account "${chosen?.label}" from ${accounts.length} candidates`);
  return chosen;
}

// Reset load balancer state (clears DB-backed cursors + sticky sessions)
export async function resetLoadBalancerState(): Promise<void> {
  configCache = null;
  await db.setting.deleteMany({ where: { key: { startsWith: "loadbalancer.rr." } } });
  await db.setting.deleteMany({ where: { key: { startsWith: "loadbalancer.sticky." } } });
  logger.info("Provider", "Load balancer state reset (cursors + sticky sessions cleared)");
}

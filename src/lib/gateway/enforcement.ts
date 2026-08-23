// Z.ROUTER — Enforcement layer
// Rate limiting, IP allowlist, and daily cost cap checks for API keys.

import { db } from "@/lib/db";
import { logger } from "./logger";
import { hashKey } from "./seed";

// ---------- In-memory rate limiter (token bucket per key) ----------
// Bucket: max N requests per 60s window. Persisted-ish via timestamps array.
const buckets = new Map<string, number[]>(); // keyId -> request timestamps (ms)
const WINDOW_MS = 60_000;
const MAX_PER_MINUTE = 60; // default; override per-key via apiKeys table (not yet)

function checkRateLimit(keyId: string): { ok: boolean; remaining: number; retryAfterMs: number } {
  const now = Date.now();
  const arr = (buckets.get(keyId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= MAX_PER_MINUTE) {
    const retryAfter = WINDOW_MS - (now - arr[0]);
    return { ok: false, remaining: 0, retryAfterMs: retryAfter };
  }
  arr.push(now);
  buckets.set(keyId, arr);
  return { ok: true, remaining: MAX_PER_MINUTE - arr.length, retryAfterMs: 0 };
}

// ---------- IP allowlist ----------

function ipInCidr(ip: string, cidr: string): boolean {
  // simple CIDR match for IPv4
  const [base, bitsStr] = cidr.split("/");
  const bits = bitsStr ? parseInt(bitsStr, 10) : 32;
  const ipParts = ip.split(".").map(Number);
  const baseParts = base.split(".").map(Number);
  if (ipParts.length !== 4 || baseParts.length !== 4) return false;
  const ipNum = (ipParts[0] << 24) | (ipParts[1] << 16) | (ipParts[2] << 8) | ipParts[3];
  const baseNum = (baseParts[0] << 24) | (baseParts[1] << 16) | (baseParts[2] << 8) | baseParts[3];
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ipNum & mask) === (baseNum & mask);
}

function ipAllowed(ip: string, allowlist: string): boolean {
  if (!allowlist.trim()) return true; // empty = allow all
  const cidrs = allowlist.split(",").map((c) => c.trim()).filter(Boolean);
  return cidrs.some((cidr) => ipInCidr(ip, cidr));
}

function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  return "127.0.0.1";
}

// ---------- Cost cap ----------

async function checkCostCap(apiKeyId: string, dailyCap: number): Promise<{ ok: boolean; spentToday: number }> {
  if (dailyCap <= 0) return { ok: true, spentToday: 0 };
  const since = new Date(Date.now() - 24 * 3600_000);
  const spent = await db.request.aggregate({
    where: { apiKeyId, createdAt: { gte: since } },
    _sum: { cost: true },
  });
  const spentToday = spent._sum.cost ?? 0;
  return { ok: spentToday < dailyCap, spentToday };
}

// ---------- Main enforcement ----------

export interface EnforcementResult {
  ok: boolean;
  error?: string;
  status?: number;
  apiKeyId?: string;
  clientName?: string;
  clientIp?: string;
}

export async function enforce(req: Request, authHeader: string | null): Promise<EnforcementResult> {
  const clientIp = getClientIp(req);

  // No auth header → local anonymous mode (no enforcement)
  if (!authHeader) {
    return { ok: true, clientIp, clientName: "local" };
  }

  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const raw = match ? match[1].trim() : authHeader.trim();
  const hash = hashKey(raw);
  const key = await db.apiKey.findUnique({ where: { keyHash: hash } });

  if (!key) return { ok: false, error: "Invalid API key", status: 401 };
  if (!key.enabled) return { ok: false, error: "API key disabled", status: 401 };

  // IP allowlist
  if (!ipAllowed(clientIp, key.ipAllowlist)) {
    logger.warn("Auth", `IP ${clientIp} rejected by allowlist for key "${key.label}"`);
    return { ok: false, error: `IP ${clientIp} not allowed`, status: 403 };
  }

  // Rate limit
  const rl = checkRateLimit(key.id);
  if (!rl.ok) {
    logger.warn("Auth", `Rate limit exceeded for key "${key.label}" — retry after ${rl.retryAfterMs}ms`);
    return { ok: false, error: `Rate limit exceeded. Retry after ${Math.ceil(rl.retryAfterMs / 1000)}s`, status: 429 };
  }

  // Cost cap
  const cc = await checkCostCap(key.id, key.dailyCostCap);
  if (!cc.ok) {
    logger.warn("Auth", `Daily cost cap ($${key.dailyCostCap}) exceeded for key "${key.label}" — spent $${cc.spentToday.toFixed(2)}`);
    return { ok: false, error: `Daily cost cap ($${key.dailyCostCap}) exceeded. Spent $${cc.spentToday.toFixed(2)} today.`, status: 402 };
  }

  // touch lastUsedAt
  db.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } }).catch(() => {});

  return { ok: true, apiKeyId: key.id, clientName: key.label, clientIp };
}

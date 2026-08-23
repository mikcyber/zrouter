"use client";

// Z.ROUTER — Gateway data hook
// Polls the real /api/gateway/* endpoints and feeds the dashboard with live data.

import { useEffect } from "react";
import { useNoc, type PersistedProfile } from "@/lib/noc/store";

async function fetchJson(url: string) {
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

function modelFromApi(m: any) {
  const providerName = String(m.providerName ?? "unknown");
  const isLocal = /ollama|vllm|lm studio|local/i.test(providerName);
  const latency = Number(m.health?.latencyMs ?? 0);
  const health = !m.enabled ? "offline" : isLocal ? "local" : latency > 500 ? "degraded" : "healthy";
  return {
    id: String(m.id),
    name: String(m.alias || m.name || "unknown"),
    provider: providerName,
    latency,
    health,
    quota: Number(m.health?.quota ?? 0),
    costPer1M: Number(m.inputPrice ?? 0),
    active: Boolean(m.enabled),
  } as const;
}

function clientFromApi(c: any) {
  const name = String(c.name ?? "unknown");
  const normalized = name.toLowerCase();
  const icon = normalized.includes("cursor")
    ? "cursor"
    : normalized.includes("claude")
      ? "terminal"
      : normalized.includes("codex")
        ? "code"
        : normalized.includes("copilot")
          ? "github"
          : "bot";
  return {
    id: normalized.replace(/[^a-z0-9]+/g, "-") || "unknown",
    name,
    icon,
    status: c.status === "connected" ? "connected" : "idle",
    requests: Number(c.requests ?? 0),
    tokens: Number(c.tokens ?? 0),
    cost: Number(c.cost ?? 0),
  } as const;
}

export function useGatewayData() {
  const setLiveStats = useNoc((s) => s.setLiveStats);
  const setTraffic = useNoc((s) => s.setTraffic);
  const setProviders = useNoc((s) => s.setProviders);
  const setModels = useNoc((s) => s.setModels);
  const setClients = useNoc((s) => s.setClients);
  const setProfiles = useNoc((s) => s.setProfiles);

  useEffect(() => {
    let cancelled = false;

    const poll = async () => {
      const [stats, reqs, provs, models, clients, profileRows] = await Promise.all([
        fetchJson("/api/gateway/stats"),
        fetchJson("/api/gateway/requests?limit=14"),
        fetchJson("/api/gateway/providers"),
        fetchJson("/api/gateway/models"),
        fetchJson("/api/gateway/clients"),
        fetchJson("/api/gateway/profiles"),
      ]);

      if (cancelled) return;

      if (stats) {
        setLiveStats({
          requests: stats.requests ?? 0,
          tokens: stats.tokens ?? 0,
          savedPct: typeof stats.savedPct === "number" ? stats.savedPct : null,
          cost: stats.cost ?? 0,
          successPct: stats.successPct ?? 100,
          rpm: stats.rpm ?? 0,
          cacheHitPct: typeof stats.cacheHitPct === "number" ? stats.cacheHitPct : 0,
          clock: stats.clock ?? "",
        });
      }

      if (Array.isArray(reqs)) {
        setTraffic(
          reqs.map((r: any) => ({
            id: r.id,
            time: (r.time ?? "").slice(11, 19),
            client: r.clientName ?? "unknown",
            task: r.taskType ?? "general",
            model: r.modelRouted || r.modelRequested || "unknown",
            latency: r.latencyMs ?? 0,
            tokens: r.totalTokens ?? 0,
            cost: r.cost ?? 0,
            status: r.status ?? "ok",
            note: r.note || undefined,
          })),
        );
      }

      if (Array.isArray(provs)) {
        setProviders(
          provs.map((p: any) => ({
            id: p.id,
            name: p.name,
            status: p.health?.status ?? "healthy",
            latency: p.health?.latencyMs ?? 0,
            errorRate: p.health?.errorRate ?? 0,
            rate429: p.health?.rate429 ?? 0,
            quota: p.health?.quota ?? 80,
            rpm: p.health?.rpm ?? 0,
            successRatio: Number(((p.health?.successRatio ?? 1) * 100).toFixed(1)),
            accounts: p.accountCount ?? 0,
            circuit: p.health?.circuit ?? "closed",
          })),
        );
      }

      if (Array.isArray(models)) setModels(models.map(modelFromApi));
      if (Array.isArray(clients?.clients)) setClients(clients.clients.map(clientFromApi));
      if (Array.isArray(profileRows)) setProfiles(profileRows as PersistedProfile[]);
    };

    poll();
    const t = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [setLiveStats, setTraffic, setProviders, setModels, setClients, setProfiles]);
}

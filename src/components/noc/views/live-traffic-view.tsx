"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  Radio,
  ArrowRight,
  Database,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Filter,
  Zap,
} from "lucide-react";
import { useNoc } from "@/lib/noc/store";
import type { TrafficEvent } from "@/lib/noc/mock-data";
import { ViewHeader } from "./view-header";
import { AnimatedNumber } from "@/components/noc/animated-number";

type StatusKey = TrafficEvent["status"];

const statusStyle: Record<StatusKey, { color: string; label: string }> = {
  ok: { color: "var(--noc-green)", label: "OK" },
  fallback: { color: "var(--noc-amber)", label: "FALLBACK" },
  cached: { color: "var(--noc-cyan)", label: "CACHED" },
  error: { color: "var(--noc-red)", label: "ERROR" },
};

type FilterKey = "all" | StatusKey;

const FILTERS: { key: FilterKey; label: string; color?: string }[] = [
  { key: "all", label: "All" },
  { key: "ok", label: "OK", color: "var(--noc-green)" },
  { key: "fallback", label: "Fallback", color: "var(--noc-amber)" },
  { key: "cached", label: "Cached", color: "var(--noc-cyan)" },
  { key: "error", label: "Error", color: "var(--noc-red)" },
];

function fmtTokens(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return `${n}`;
}

function fmtCost(n: number) {
  if (n <= 0) return "$0";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

function StatusBadge({ status }: { status: StatusKey }) {
  const s = statusStyle[status];
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
      style={{ backgroundColor: `color-mix(in oklch, ${s.color} 14%, transparent)`, color: s.color }}
    >
      {status === "ok" && <CheckCircle2 className="h-2.5 w-2.5" />}
      {status === "error" && <AlertTriangle className="h-2.5 w-2.5" />}
      {s.label}
    </span>
  );
}

function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex flex-col items-end">
      <span className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">{label}</span>
      <span className="font-mono text-[14px] font-bold tabular-nums" style={{ color: tone ?? "white" }}>
        {value}
      </span>
    </div>
  );
}

export function LiveTrafficView() {
  const traffic = useNoc((s) => s.traffic);
  const requests = useNoc((s) => s.requests);
  const rpm = useNoc((s) => s.rpm);
  const successPct = useNoc((s) => s.successPct);

  const [filter, setFilter] = useState<FilterKey>("all");

  const filtered = useMemo(
    () => (filter === "all" ? traffic : traffic.filter((t) => t.status === filter)),
    [traffic, filter],
  );

  const dist = useMemo(() => {
    const counts: Record<StatusKey, number> = { ok: 0, fallback: 0, cached: 0, error: 0 };
    for (const t of traffic) counts[t.status]++;
    return counts;
  }, [traffic]);

  const totalDist = dist.ok + dist.fallback + dist.cached + dist.error || 1;

  const topClients = useMemo(() => {
    const map = new Map<string, { count: number; tokens: number; cost: number; last: string }>();
    for (const t of traffic) {
      const e = map.get(t.client) ?? { count: 0, tokens: 0, cost: 0, last: t.time };
      e.count++;
      e.tokens += t.tokens;
      e.cost += t.cost;
      e.last = t.time;
      map.set(t.client, e);
    }
    return [...map.entries()].sort((a, b) => b[1].count - a[1].count);
  }, [traffic]);

  const totalCount = traffic.length;

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Activity}
        title="Live Traffic"
        subtitle="Real-time request stream through the AI gateway"
        badge={{ text: "LIVE", tone: "red" }}
        actions={
          <div className="hidden items-center gap-4 sm:flex">
            <Stat label="requests" value={<AnimatedNumber value={requests} />} />
            <Stat label="rpm" value={<AnimatedNumber value={rpm} />} tone="var(--noc-cyan)" />
            <Stat
              label="success"
              value={
                <>
                  <AnimatedNumber value={successPct} decimals={1} />%
                </>
              }
              tone="var(--noc-green)"
            />
          </div>
        }
      />

      {/* filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
          <Filter className="h-3 w-3" /> filter
        </span>
        {FILTERS.map((f) => {
          const active = filter === f.key;
          const count = f.key === "all" ? totalCount : dist[f.key as StatusKey];
          const color = f.color;
          return (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className="group flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-all"
              style={{
                borderColor: active && color ? color : "var(--noc-border)",
                color: active && color ? color : active ? "white" : "var(--muted-foreground)",
                backgroundColor:
                  active && color
                    ? `color-mix(in oklch, ${color} 14%, transparent)`
                    : "var(--noc-panel)",
              }}
            >
              {color && (
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: color, opacity: active ? 1 : 0.5 }}
                />
              )}
              {f.label}
              <span className="font-mono text-[10px] opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 xl:grid-cols-[1fr_320px]">
        {/* ---------------- main traffic log ---------------- */}
        <div className="noc-panel flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-[var(--noc-red)]" />
              <span className="text-[12px] font-bold tracking-wide text-white">REQUEST STREAM</span>
              <span className="noc-pulse h-1.5 w-1.5 rounded-full bg-[var(--noc-red)] text-[var(--noc-red)]" />
            </div>
            <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
              {filtered.length}/{totalCount} shown · newest first
            </span>
          </div>

          {/* table header (md+) */}
          <div className="hidden grid-cols-[64px_1fr_0.9fr_1.4fr_60px_72px_64px_88px] gap-2 border-b border-[var(--noc-border-soft)] px-3 py-2 text-[9px] uppercase tracking-wide text-[var(--muted-foreground)] md:grid">
            <span>Time</span>
            <span>Client</span>
            <span>Task</span>
            <span>Model</span>
            <span className="text-right">Latency</span>
            <span className="text-right">Tokens</span>
            <span className="text-right">Cost</span>
            <span>Status</span>
          </div>

          <div className="noc-scroll max-h-[640px] flex-1 overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <div className="grid place-items-center py-12 text-[12px] text-[var(--muted-foreground)]">
                No events match this filter.
              </div>
            ) : (
              <div className="space-y-1">
                {filtered.map((t, i) => {
                  const s = statusStyle[t.status];
                  const isNew = i === 0;
                  return (
                    <div
                      key={t.id}
                      className={`noc-panel-2 rounded-md px-3 py-2 transition-colors hover:border-[var(--noc-cyan)]/25 ${
                        isNew ? "noc-fade-up border-[var(--noc-cyan)]/25" : ""
                      }`}
                    >
                      {/* desktop grid row */}
                      <div className="hidden grid-cols-[64px_1fr_0.9fr_1.4fr_60px_72px_64px_88px] items-center gap-2 md:grid">
                        <span className="flex items-center gap-1 font-mono text-[10px] text-[var(--muted-foreground)]">
                          <Clock className="h-2.5 w-2.5" />
                          {t.time}
                        </span>
                        <span className="truncate text-[12px] font-semibold text-white">{t.client}</span>
                        <span className="truncate text-[11px] text-[var(--muted-foreground)]">{t.task}</span>
                        <span className="flex min-w-0 items-center gap-1 text-[11px] text-white/85">
                          {t.status === "fallback" && (
                            <ArrowRight className="h-2.5 w-2.5 shrink-0" style={{ color: s.color }} />
                          )}
                          {t.status === "cached" && (
                            <Database className="h-2.5 w-2.5 shrink-0" style={{ color: s.color }} />
                          )}
                          <span className="truncate">{t.model}</span>
                        </span>
                        <span className="text-right font-mono text-[10px] text-white/70">{t.latency}ms</span>
                        <span className="text-right font-mono text-[10px] text-[var(--noc-cyan)]/90">
                          {fmtTokens(t.tokens)}
                        </span>
                        <span className="text-right font-mono text-[10px] text-[var(--noc-amber)]/90">
                          {fmtCost(t.cost)}
                        </span>
                        <StatusBadge status={t.status} />
                      </div>

                      {/* mobile stacked row */}
                      <div className="md:hidden">
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-2.5 w-2.5 shrink-0 text-[var(--muted-foreground)]" />
                          <span className="font-mono text-[10px] text-[var(--muted-foreground)]">{t.time}</span>
                          <span className="text-[12px] font-semibold text-white">{t.client}</span>
                          <span className="truncate text-[10px] text-[var(--muted-foreground)]">· {t.task}</span>
                          <span className="ml-auto shrink-0">
                            <StatusBadge status={t.status} />
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <span className="flex min-w-0 items-center gap-1 text-[11px] text-white/85">
                            {t.status === "fallback" && (
                              <ArrowRight className="h-2.5 w-2.5 shrink-0" style={{ color: s.color }} />
                            )}
                            {t.status === "cached" && (
                              <Database className="h-2.5 w-2.5 shrink-0" style={{ color: s.color }} />
                            )}
                            <span className="truncate">{t.model}</span>
                          </span>
                          <span className="ml-auto shrink-0 font-mono text-[10px]">
                            <span className="text-white/60">{t.latency}ms</span>
                            <span className="mx-1 text-[var(--noc-cyan)]/80">{fmtTokens(t.tokens)}</span>
                            <span className="text-[var(--noc-amber)]/80">{fmtCost(t.cost)}</span>
                          </span>
                        </div>
                      </div>

                      {t.note && (
                        <div className="mt-1 text-[10px] italic" style={{ color: s.color }}>
                          ↳ {t.note}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ---------------- right rail ---------------- */}
        <div className="grid gap-3">
          {/* live stats panel */}
          <div className="noc-panel flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-[var(--noc-cyan)]" />
                <span className="text-[12px] font-bold tracking-wide text-white">LIVE STATS</span>
              </div>
              <span className="font-mono text-[10px] text-[var(--muted-foreground)]">last {totalCount} req</span>
            </div>
            <div className="p-4">
              {/* rpm sparkline hero */}
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
                    Requests / min
                  </div>
                  <div className="font-mono text-[24px] font-bold tabular-nums leading-none text-white">
                    <AnimatedNumber value={rpm} />
                  </div>
                  <div className="mt-1 text-[10px] text-[var(--muted-foreground)]">
                    Based on requests in the last 60 seconds
                  </div>
                </div>
              </div>

              {/* status distribution */}
              <div className="mt-4">
                <div className="mb-2 text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
                  Status distribution
                </div>
                <div className="space-y-1.5">
                  {(["ok", "fallback", "cached", "error"] as const).map((k) => {
                    const count = dist[k];
                    const pct = (count / totalDist) * 100;
                    const s = statusStyle[k];
                    return (
                      <div key={k}>
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-semibold" style={{ color: s.color }}>
                            {s.label}
                          </span>
                          <span className="font-mono text-[var(--muted-foreground)]">
                            {count} · {pct.toFixed(0)}%
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${pct}%`, backgroundColor: s.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* top clients panel */}
          <div className="noc-panel flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[var(--noc-violet)]" />
                <span className="text-[12px] font-bold tracking-wide text-white">TOP CLIENTS</span>
              </div>
              <span className="font-mono text-[10px] text-[var(--muted-foreground)]">by request count</span>
            </div>
            <div className="noc-scroll max-h-[280px] flex-1 overflow-y-auto p-2.5">
              <div className="space-y-1.5">
                {topClients.map(([name, e], i) => {
                  const maxCount = topClients[0]?.[1].count || 1;
                  const share = (e.count / maxCount) * 100;
                  return (
                    <div
                      key={name}
                      className="noc-panel-2 rounded-md p-2.5 transition-colors hover:border-[var(--noc-cyan)]/25"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <span className="text-[12px] font-semibold text-white">{name}</span>
                        </div>
                        <span className="font-mono text-[11px] font-bold text-[var(--noc-cyan)]">
                          {e.count} req
                        </span>
                      </div>
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/5">
                        <div
                          className="h-full rounded-full bg-[var(--noc-violet)]"
                          style={{ width: `${share}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[10px] text-[var(--muted-foreground)]">
                        <span className="font-mono">{fmtTokens(e.tokens)} tok</span>
                        <span className="font-mono text-[var(--noc-amber)]/90">{fmtCost(e.cost)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

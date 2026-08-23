"use client";

import { useState } from "react";
import { Cpu, Trophy, Zap, DollarSign, Gauge, Activity, Pencil, Star } from "lucide-react";
import { healthColor, healthLabel, type ModelNode } from "@/lib/noc/mock-data";
import { useNoc } from "@/lib/noc/store";
import { ViewHeader } from "./view-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type SortKey = "score" | "latency" | "cost" | "quota";

const scoreOf = (m: ModelNode) =>
  (100 - m.latency) * 0.3 + m.quota * 0.4 + (m.costPer1M === 0 ? 40 : 30 - m.costPer1M) * 0.3;

export function ModelsView() {
  const { selectedModelId, setSelectedModel, setView, models } = useNoc();
  const [sort, setSort] = useState<SortKey>("score");

  const sorted = [...models].sort((a, b) => {
    if (sort === "latency") return a.latency - b.latency;
    if (sort === "cost") return a.costPer1M - b.costPer1M;
    if (sort === "quota") return b.quota - a.quota;
    return scoreOf(b) - scoreOf(a);
  });

  const selected = (models.find((m) => m.id === selectedModelId) ?? models[0])!;
  const active = models.filter((m) => m.active).length;
  const avgLatency = models.length ? Math.round(models.reduce((s, m) => s + m.latency, 0) / models.length) : 0;
  const cheapest = [...models].sort((a, b) => a.costPer1M - b.costPer1M)[0];

  if (models.length === 0) {
    return (
      <div className="space-y-3">
        <ViewHeader icon={Cpu} title="Models" subtitle="Live model definitions and observed health" badge={{ text: "NO DATA", tone: "amber" }} />
        <div className="noc-panel grid place-items-center py-16 text-[12px] text-[var(--muted-foreground)]">
          No model definitions are available from the gateway yet.
        </div>
      </div>
    );
  }

  const sortBtns: { key: SortKey; label: string; icon: typeof Trophy }[] = [
    { key: "score", label: "Score", icon: Trophy },
    { key: "latency", label: "Latency", icon: Zap },
    { key: "cost", label: "Cost", icon: DollarSign },
    { key: "quota", label: "Quota", icon: Gauge },
  ];

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Cpu}
        title="Models"
        subtitle="Rank, compare, and manage every routed model"
        badge={{ text: `${models.length} MODELS`, tone: "cyan" }}
      />

      {/* top stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total Models", value: models.length, icon: Cpu, color: "var(--noc-cyan)" },
          { label: "Active", value: active, icon: Activity, color: "var(--noc-green)" },
          { label: "Avg Latency", value: `${avgLatency}ms`, icon: Zap, color: "var(--noc-amber)" },
          { label: "Cheapest", value: cheapest.name, icon: DollarSign, color: "var(--noc-green)" },
        ].map((s) => (
          <div key={s.label} className="noc-panel flex items-center gap-3 p-3">
            <span
              className="grid h-8 w-8 place-items-center rounded-md"
              style={{ backgroundColor: `color-mix(in oklch, ${s.color} 14%, transparent)`, color: s.color }}
            >
              <s.icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">{s.label}</div>
              <div className="truncate text-[15px] font-bold text-white">{s.value}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* leaderboard table */}
        <div className="noc-panel min-w-0 overflow-hidden">
          {/* sort row */}
          <div className="flex items-center gap-2 border-b border-[var(--noc-border)] px-3 py-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Sort by
            </span>
            <div className="flex flex-wrap gap-1">
              {sortBtns.map((b) => (
                <button
                  key={b.key}
                  onClick={() => setSort(b.key)}
                  className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                    sort === b.key
                      ? "border-[var(--noc-cyan)]/50 bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]"
                      : "border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[var(--muted-foreground)] hover:text-white"
                  }`}
                >
                  <b.icon className="h-3 w-3" />
                  {b.label}
                </button>
              ))}
            </div>
          </div>
          {/* table */}
          <div className="noc-scroll max-h-[560px] overflow-auto">
            <table className="w-full text-left">
              <thead className="sticky top-0 z-10 bg-[var(--noc-panel)] text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
                <tr className="border-b border-[var(--noc-border)]">
                  <th className="px-3 py-2 font-medium">#</th>
                  <th className="px-2 py-2 font-medium">Model</th>
                  <th className="px-2 py-2 font-medium">Provider</th>
                  <th className="px-2 py-2 text-right font-medium">Latency</th>
                  <th className="px-2 py-2 font-medium">Quota</th>
                  <th className="px-2 py-2 text-right font-medium">Cost/1M</th>
                  <th className="px-2 py-2 text-right font-medium">Score</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="text-[12px]">
                {sorted.map((m, i) => {
                  const color = healthColor(m.health);
                  const isSel = selected.id === m.id;
                  return (
                    <tr
                      key={m.id}
                      onClick={() => setSelectedModel(m.id)}
                      className={`cursor-pointer border-b border-[var(--noc-border-soft)] transition-colors ${
                        isSel ? "bg-[var(--noc-cyan)]/[0.06]" : "hover:bg-white/[0.02]"
                      }`}
                    >
                      <td className="px-3 py-2.5">
                        <span
                          className={`grid h-5 w-5 place-items-center rounded text-[10px] font-bold ${
                            i === 0
                              ? "bg-[var(--noc-amber)]/20 text-[var(--noc-amber)]"
                              : i === 1
                                ? "bg-white/10 text-white/70"
                                : i === 2
                                  ? "bg-[var(--noc-amber)]/10 text-[var(--noc-amber)]/70"
                                  : "bg-white/5 text-[var(--muted-foreground)]"
                          }`}
                        >
                          {i + 1}
                        </span>
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="noc-pulse h-2 w-2 rounded-full" style={{ backgroundColor: color, color }} />
                          <span className="font-semibold text-white">{m.name}</span>
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-[var(--muted-foreground)]">{m.provider}</td>
                      <td className="px-2 py-2.5 text-right font-mono" style={{ color }}>
                        {m.latency}ms
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <div className="h-1 w-14 overflow-hidden rounded-full bg-white/5">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${m.quota}%`,
                                backgroundColor: m.quota > 60 ? "var(--noc-green)" : m.quota > 30 ? "var(--noc-amber)" : "var(--noc-red)",
                              }}
                            />
                          </div>
                          <span className="font-mono text-[10px] text-white/60">{m.quota}%</span>
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-white/80">
                        {m.costPer1M === 0 ? <span className="text-[var(--noc-green)]">FREE</span> : `$${m.costPer1M}`}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono font-bold" style={{ color }}>
                        {Math.round(scoreOf(m))}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase"
                          style={{ backgroundColor: `color-mix(in oklch, ${color} 14%, transparent)`, color }}
                        >
                          {m.active ? healthLabel(m.health) : "DISABLED"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* detail rail */}
        <div className="space-y-3">
          <div className="noc-panel glow-cyan p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="noc-pulse h-2.5 w-2.5 rounded-full" style={{ backgroundColor: healthColor(selected.health), color: healthColor(selected.health) }} />
                  <h3 className="text-[16px] font-bold text-white">{selected.name}</h3>
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">{selected.provider}</p>
              </div>
              <Badge
                className="border-0"
                style={{ backgroundColor: `color-mix(in oklch, ${healthColor(selected.health)} 16%, transparent)`, color: healthColor(selected.health) }}
              >
                {healthLabel(selected.health)}
              </Badge>
            </div>

            {/* latency spark */}
            <div className="mt-3 noc-panel-2 rounded-lg p-3">
              <div className="flex items-center justify-between text-[10px] text-[var(--muted-foreground)]">
                <span className="flex items-center gap-1">
                  <Activity className="h-3 w-3" /> Observed latency
                </span>
                <span className="font-mono text-white/70">{selected.latency}ms</span>
              </div>
              <div className="mt-2 text-[10px] text-[var(--muted-foreground)]">
                Latency is derived from recorded gateway requests; no synthetic history is shown.
              </div>
            </div>

            {/* quota ring */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="noc-panel-2 rounded-lg p-3 text-center">
                <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Quota left</div>
                <div className="mt-1 text-[20px] font-bold text-white">{selected.quota}%</div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/5">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${selected.quota}%`,
                      backgroundColor: selected.quota > 60 ? "var(--noc-green)" : selected.quota > 30 ? "var(--noc-amber)" : "var(--noc-red)",
                    }}
                  />
                </div>
              </div>
              <div className="noc-panel-2 rounded-lg p-3 text-center">
                <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Cost / 1M tok</div>
                <div className="mt-1 text-[20px] font-bold text-white">
                  {selected.costPer1M === 0 ? "$0" : `$${selected.costPer1M}`}
                </div>
                <div className="mt-1 text-[9px] text-[var(--muted-foreground)]">
                  {selected.costPer1M === 0 ? "local · free" : `~$${((selected.costPer1M / 1_000_000) * 1000).toFixed(4)}/1K`}
                </div>
              </div>
            </div>

            {/* capabilities */}
            <div className="mt-3">
              <div className="mb-1.5 text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Capabilities</div>
              <div className="flex flex-wrap gap-1">
                <span className="text-[10px] text-[var(--muted-foreground)]">
                  Capability metadata is not supplied by the gateway model definition.
                </span>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <Button
                size="sm"
                className="flex-1 border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/25"
                onClick={() => setView("profiles")}
              >
                <Star className="mr-1 h-3 w-3" /> Open Profiles
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-white/80 hover:text-white"
                onClick={() => setView("router-studio")}
              >
                <Pencil className="mr-1 h-3 w-3" /> Edit Route
              </Button>
            </div>
          </div>

          {/* mini score breakdown */}
          <div className="noc-panel p-4">
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-white">Score breakdown</div>
            <div className="space-y-1.5 text-[11px]">
              {[
                { label: "Latency score", v: 100 - selected.latency, max: 100 },
                { label: "Quota score", v: selected.quota, max: 100 },
                { label: "Cost score", v: selected.costPer1M === 0 ? 40 : 30 - selected.costPer1M, max: 40 },
              ].map((row) => (
                <div key={row.label} className="flex items-center gap-2">
                  <span className="w-24 shrink-0 text-[var(--muted-foreground)]">{row.label}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-[var(--noc-cyan)]"
                      style={{ width: `${(row.v / row.max) * 100}%` }}
                    />
                  </div>
                  <span className="w-8 text-right font-mono text-white/70">{Math.round(row.v)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

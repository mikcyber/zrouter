"use client";

import { useNoc } from "@/lib/noc/store";
import { Radio, ArrowRight, Database, AlertTriangle, CheckCircle2, Clock } from "lucide-react";

const statusStyle: Record<string, { color: string; label: string }> = {
  ok: { color: "var(--noc-green)", label: "OK" },
  fallback: { color: "var(--noc-amber)", label: "FALLBACK" },
  cached: { color: "var(--noc-cyan)", label: "CACHED" },
  error: { color: "var(--noc-red)", label: "ERROR" },
};

function fmtTokens(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return `${n}`;
}

export function LiveTraffic() {
  const traffic = useNoc((s) => s.traffic);

  return (
    <div className="noc-panel flex flex-col">
      <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-[var(--noc-red)]" />
          <span className="text-[12px] font-bold tracking-wide text-white">LIVE TRAFFIC</span>
          <span className="noc-pulse h-1.5 w-1.5 rounded-full bg-[var(--noc-red)] text-[var(--noc-red)]" />
        </div>
        <span className="text-[10px] text-[var(--muted-foreground)]">last {traffic.length} requests</span>
      </div>
      <div className="noc-scroll max-h-[332px] flex-1 overflow-y-auto p-2">
        <div className="space-y-1">
          {traffic.map((t, i) => {
            const s = statusStyle[t.status];
            return (
              <div
                key={t.id}
                className={`noc-panel-2 rounded-md px-2.5 py-1.5 transition-colors hover:border-[var(--noc-cyan)]/20 ${
                  i === 0 ? "noc-fade-up border-[var(--noc-cyan)]/30" : ""
                }`}
              >
                {/* row 1: time + client + task + status */}
                <div className="flex items-center gap-1.5">
                  <Clock className="h-2.5 w-2.5 shrink-0 text-[var(--muted-foreground)]" />
                  <span className="font-mono text-[10px] text-[var(--muted-foreground)]">{t.time}</span>
                  <span className="text-[11px] font-semibold text-white/90">{t.client}</span>
                  <span className="truncate text-[10px] text-[var(--muted-foreground)]">· {t.task}</span>
                  <span
                    className="ml-auto inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold"
                    style={{ backgroundColor: `color-mix(in oklch, ${s.color} 14%, transparent)`, color: s.color }}
                  >
                    {t.status === "ok" && <CheckCircle2 className="h-2.5 w-2.5" />}
                    {t.status === "error" && <AlertTriangle className="h-2.5 w-2.5" />}
                    {s.label}
                  </span>
                </div>
                {/* row 2: model + metrics */}
                <div className="mt-1 flex items-center gap-2 pl-4">
                  <span className="flex min-w-0 items-center gap-1 text-[11px] text-white/80">
                    {t.status === "fallback" && <ArrowRight className="h-2.5 w-2.5 shrink-0 text-[var(--noc-amber)]" />}
                    {t.status === "cached" && <Database className="h-2.5 w-2.5 shrink-0 text-[var(--noc-cyan)]" />}
                    <span className="truncate">{t.model}</span>
                  </span>
                  <span className="ml-auto flex shrink-0 items-center gap-2.5 font-mono text-[10px]">
                    <span className="text-white/60">{t.latency}ms</span>
                    <span className="text-[var(--noc-cyan)]/80">{fmtTokens(t.tokens)}</span>
                    <span className="text-[var(--noc-amber)]/80">${t.cost.toFixed(2)}</span>
                  </span>
                </div>
                {t.note && (
                  <div className="mt-0.5 pl-4 text-[9px] italic" style={{ color: s.color }}>
                    ↳ {t.note}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

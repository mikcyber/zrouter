"use client";

import { healthColor } from "@/lib/noc/mock-data";
import { useNoc } from "@/lib/noc/store";
import { Cpu, Trophy } from "lucide-react";

export function ModelHealth() {
  const { selectedModelId, setSelectedModel, models } = useNoc();
  const ranked = [...models].sort((a, b) => {
    // simple score: latency-lower better, quota-higher better, cost-lower better
    const score = (m: (typeof models)[number]) =>
      (100 - m.latency) * 0.3 + m.quota * 0.4 + (m.costPer1M === 0 ? 40 : 30 - m.costPer1M) * 0.3;
    return score(b) - score(a);
  });

  return (
    <div className="noc-panel flex flex-col">
      <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[var(--noc-cyan)]" />
          <span className="text-[12px] font-bold tracking-wide text-white">MODEL HEALTH</span>
        </div>
        <span className="flex items-center gap-1 text-[10px] text-[var(--muted-foreground)]">
          <Trophy className="h-3 w-3 text-[var(--noc-amber)]" /> ranked by score
        </span>
      </div>
      <div className="noc-scroll max-h-[332px] flex-1 overflow-y-auto p-2">
        <div className="grid gap-1.5">
          {ranked.map((m, i) => {
            const color = healthColor(m.health);
            const isSel = selectedModelId === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setSelectedModel(m.id)}
                className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-all ${
                  isSel
                    ? "border-[var(--noc-cyan)]/50 bg-[var(--noc-cyan)]/[0.07] glow-cyan"
                    : "border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] hover:border-[var(--noc-cyan)]/30"
                }`}
              >
                <span
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded text-[10px] font-bold ${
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
                <span className="noc-pulse h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color, color }} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[12px] font-semibold text-white">{m.name}</span>
                    {!m.active && <span className="text-[9px] text-[var(--muted-foreground)]">· disabled</span>}
                  </div>
                  <div className="text-[10px] text-[var(--muted-foreground)]">{m.provider}</div>
                </div>
                <div className="flex items-center gap-3 text-right">
                  <div>
                    <div className="font-mono text-[11px] font-bold" style={{ color }}>
                      {m.latency}ms
                    </div>
                    <div className="text-[8px] uppercase text-[var(--muted-foreground)]">lat</div>
                  </div>
                  <div className="hidden sm:block">
                    <div className="font-mono text-[11px] text-white/80">
                      {m.costPer1M === 0 ? "FREE" : `$${m.costPer1M}`}
                    </div>
                    <div className="text-[8px] uppercase text-[var(--muted-foreground)]">/1M</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

"use client";

import { DollarSign, Coins } from "lucide-react";
import { useNoc } from "@/lib/noc/store";
import { AnimatedNumber } from "./animated-number";

export function CostIntelligence() {
  const cacheHitPct = useNoc((s) => s.cacheHitPct);
  const cost = useNoc((s) => s.cost);
  const savedPct = useNoc((s) => s.savedPct);
  const hasSavings = typeof savedPct === "number";

  return (
    <div className="noc-panel flex flex-col">
      <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-[var(--noc-amber)]" />
          <span className="text-[12px] font-bold tracking-wide text-white">COST INTELLIGENCE</span>
        </div>
        <span className="rounded bg-[var(--noc-cyan)]/15 px-1.5 py-0.5 text-[9px] font-bold text-[var(--noc-cyan)]">
          LIVE DATA
        </span>
      </div>
      <div className="p-4">
        <div className="noc-panel-2 rounded-lg p-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Actual spend</div>
              <div className="mt-0.5 font-mono text-[15px] font-bold text-white">
                <AnimatedNumber value={cost} format="currency" decimals={2} />
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Saved</div>
              <div className="mt-0.5 font-mono text-[15px] font-bold text-[var(--muted-foreground)]">
                {hasSavings ? `${savedPct.toFixed(1)}%` : "—"}
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Baseline</div>
              <div className="mt-0.5 font-mono text-[15px] font-bold text-[var(--muted-foreground)]">
                {hasSavings ? "recorded" : "not set"}
              </div>
            </div>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/5">
            <div
              className="h-full rounded-full bg-[var(--noc-green)] transition-all"
              style={{ width: `${hasSavings ? Math.max(0, Math.min(100, savedPct)) : 0}%` }}
            />
          </div>
          <div className="mt-1 text-[10px] text-[var(--muted-foreground)]">
            {hasSavings
              ? `${savedPct.toFixed(1)}% recorded savings`
              : "Savings baseline is not recorded by the gateway yet"}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="noc-panel-2 rounded-lg p-2.5">
            <div className="flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
              <Coins className="h-3 w-3 text-[var(--noc-cyan)]" /> Cache hit rate
            </div>
            <div className="mt-1 font-mono text-[16px] font-bold text-[var(--noc-cyan)]">
              <AnimatedNumber value={cacheHitPct} decimals={1} />%
            </div>
          </div>
          <div className="noc-panel-2 rounded-lg p-2.5">
            <div className="flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
              <Coins className="h-3 w-3 text-[var(--noc-green)]" /> Tokens avoided
            </div>
            <div className="mt-1 font-mono text-[16px] font-bold text-[var(--muted-foreground)]">—</div>
          </div>
        </div>

        <div className="mt-3 rounded-lg border border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-2.5">
          <div className="text-[10px] font-semibold text-white/80">Cost recommendation</div>
          <p className="mt-0.5 text-[10px] leading-relaxed text-[var(--muted-foreground)]">
            Recommendations will appear after the gateway records a comparison baseline and enough routed traffic.
          </p>
        </div>
      </div>
    </div>
  );
}

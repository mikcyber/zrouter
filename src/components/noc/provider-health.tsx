"use client";

import { useNoc } from "@/lib/noc/store";
import { healthColor, healthLabel } from "@/lib/noc/mock-data";
import { Server, ShieldAlert, Activity, Gauge } from "lucide-react";

function Metric({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]/70">{label}</span>
      <span className="font-mono text-[11px] font-semibold" style={{ color: tone ?? "rgba(255,255,255,0.85)" }}>
        {value}
      </span>
    </div>
  );
}

const circuitStyle: Record<string, { label: string; cls: string }> = {
  closed: { label: "CLOSED", cls: "text-[var(--noc-green)]" },
  "half-open": { label: "HALF-OPEN", cls: "text-[var(--noc-amber)]" },
  open: { label: "OPEN", cls: "text-[var(--noc-red)]" },
};

export function ProviderHealth() {
  const providers = useNoc((s) => s.providers);

  return (
    <div className="noc-panel flex flex-col">
      <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-[var(--noc-cyan)]" />
          <span className="text-[12px] font-bold tracking-wide text-white">PROVIDER HEALTH</span>
        </div>
        <span className="flex items-center gap-1 text-[10px] text-[var(--muted-foreground)]">
          <Activity className="h-3 w-3 text-[var(--noc-green)]" />
          {providers.filter((p) => p.status === "healthy" || p.status === "local").length}/{providers.length} healthy
        </span>
      </div>
      <div className="noc-scroll max-h-[332px] flex-1 overflow-y-auto p-2.5">
        <div className="grid gap-2">
          {providers.map((p) => {
            const color = healthColor(p.status);
            const c = circuitStyle[p.circuit];
            return (
              <div
                key={p.id}
                className="noc-panel-2 group rounded-lg p-3 transition-colors hover:border-[var(--noc-cyan)]/30"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="noc-pulse h-2 w-2 rounded-full" style={{ backgroundColor: color, color }} />
                    <span className="text-[12px] font-semibold text-white">{p.name}</span>
                    <span className="text-[9px] font-bold uppercase tracking-wide" style={{ color }}>
                      {healthLabel(p.status)}
                    </span>
                  </div>
                  <span className={`font-mono text-[10px] font-bold ${c.cls}`}>{c.label}</span>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-2 border-t border-[var(--noc-border-soft)] pt-2">
                  <Metric label="Latency" value={`${p.latency}ms`} tone={p.latency > 200 ? "var(--noc-amber)" : undefined} />
                  <Metric label="Success" value={`${p.successRatio}%`} />
                  <Metric label="429 / err" value={`${p.rate429}% / ${p.errorRate}%`} tone={p.errorRate > 2 ? "var(--noc-red)" : undefined} />
                  <Metric label="RPM" value={`${p.rpm}`} />
                </div>
                {/* quota + accounts row */}
                <div className="mt-2 flex items-center gap-3">
                  <div className="flex-1">
                    <div className="flex items-center justify-between text-[9px] text-[var(--muted-foreground)]">
                      <span className="flex items-center gap-1">
                        <Gauge className="h-2.5 w-2.5" /> QUOTA
                      </span>
                      <span className="font-mono">{p.quota}%</span>
                    </div>
                    <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-white/5">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${p.quota}%`,
                          backgroundColor: p.quota > 60 ? "var(--noc-green)" : p.quota > 30 ? "var(--noc-amber)" : "var(--noc-red)",
                        }}
                      />
                    </div>
                  </div>
                  <span className="flex items-center gap-1 rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-[var(--muted-foreground)]">
                    <ShieldAlert className="h-2.5 w-2.5" />
                    {p.accounts} acct{p.accounts > 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

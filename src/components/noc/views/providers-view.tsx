"use client";

import { Server, ShieldAlert, Gauge, ArrowRight, ServerCog } from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { useNoc } from "@/lib/noc/store";
import { healthColor, healthLabel, type ProviderHealth } from "@/lib/noc/mock-data";

/* ---------- Stat mini-card ---------- */
function StatMini({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  tone?: string;
  icon?: typeof Server;
}) {
  return (
    <div className="noc-panel flex items-center justify-between gap-3 rounded-lg p-3.5">
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">{label}</div>
        <div
          className="mt-1 font-mono text-[22px] font-bold leading-none"
          style={{ color: tone ?? "rgba(255,255,255,0.92)" }}
        >
          {value}
        </div>
      </div>
      {Icon && (
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-md border"
          style={{
            borderColor: `color-mix(in oklch, ${tone ?? "var(--noc-cyan)"} 30%, transparent)`,
            backgroundColor: `color-mix(in oklch, ${tone ?? "var(--noc-cyan)"} 10%, transparent)`,
            color: tone ?? "var(--noc-cyan)",
          }}
        >
          <Icon className="h-4 w-4" />
        </span>
      )}
    </div>
  );
}

/* ---------- Single metric ---------- */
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

/* =================================================================
   Provider card
   ================================================================= */

function ProviderCard({ provider }: { provider: ProviderHealth }) {
  const setView = useNoc((s) => s.setView);
  const color = healthColor(provider.status);

  return (
    <div className="noc-panel-2 group flex flex-col rounded-lg p-4 transition-colors hover:border-[var(--noc-cyan)]/30">
      {/* ----- header ----- */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="noc-pulse h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color, color }} />
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-white">{provider.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span
                className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
                style={{
                  color,
                  backgroundColor: `color-mix(in oklch, ${color} 12%, transparent)`,
                }}
              >
                {healthLabel(provider.status)}
              </span>
            </div>
          </div>
        </div>
        <span className="shrink-0 rounded border border-[var(--noc-border)] bg-[var(--noc-panel)] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[var(--muted-foreground)]">
          CB · NOT REPORTED
        </span>
      </div>

      {/* ----- metric grid ----- */}
      <div className="mt-3 grid grid-cols-3 gap-2.5 border-t border-[var(--noc-border-soft)] pt-3">
        <Metric
          label="Latency"
          value={`${provider.latency}ms`}
          tone={provider.latency > 200 ? "var(--noc-amber)" : undefined}
        />
        <Metric
          label="Success"
          value={`${provider.successRatio}%`}
          tone={provider.successRatio < 95 ? "var(--noc-amber)" : "var(--noc-green)"}
        />
        <Metric
          label="429 rate"
          value={`${provider.rate429}%`}
          tone={provider.rate429 > 1 ? "var(--noc-red)" : undefined}
        />
        <Metric
          label="Error"
          value={`${provider.errorRate}%`}
          tone={provider.errorRate > 2 ? "var(--noc-red)" : undefined}
        />
        <Metric label="RPM" value={`${provider.rpm}`} />
        <Metric
          label="Quota"
          value={`${provider.quota}%`}
          tone={
            provider.quota < 30 ? "var(--noc-red)" : provider.quota < 60 ? "var(--noc-amber)" : "var(--noc-green)"
          }
        />
      </div>

      {/* ----- quota bar ----- */}
      <div className="mt-2.5">
        <div className="flex items-center justify-between text-[9px] text-[var(--muted-foreground)]">
          <span className="flex items-center gap-1">
            <Gauge className="h-2.5 w-2.5" /> QUOTA REMAINING
          </span>
          <span className="font-mono">{provider.quota}%</span>
        </div>
        <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-white/5">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${provider.quota}%`,
              backgroundColor:
                provider.quota > 60
                  ? "var(--noc-green)"
                  : provider.quota > 30
                    ? "var(--noc-amber)"
                    : "var(--noc-red)",
            }}
          />
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 border-t border-[var(--noc-border-soft)] pt-3">
        <button
          type="button"
          onClick={() => setView("accounts")}
          className="group/acct flex items-center gap-1.5 rounded border border-[var(--noc-border)] bg-[var(--noc-panel)] px-2 py-1 text-[10px] text-[var(--muted-foreground)] transition-colors hover:border-[var(--noc-cyan)]/40 hover:text-[var(--noc-cyan)]"
        >
          <ShieldAlert className="h-3 w-3" />
          {provider.accounts} account{provider.accounts > 1 ? "s" : ""}
          <ArrowRight className="h-3 w-3 opacity-50 transition-transform group-hover/acct:translate-x-0.5" />
        </button>
        <span className="text-[10px] text-[var(--muted-foreground)]">Health is derived from recorded gateway requests.</span>
      </div>
    </div>
  );
}

/* =================================================================
   Main view
   ================================================================= */

export function ProvidersView() {
  const providers = useNoc((s) => s.providers);
  const setView = useNoc((s) => s.setView);

  const total = providers.length;
  const healthy = providers.filter((p) => p.status === "healthy" || p.status === "local").length;
  const degraded = providers.filter((p) => p.status === "degraded").length;
  const totalAccounts = providers.reduce((acc, p) => acc + p.accounts, 0);

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Server}
        title="Providers"
        subtitle="Health, circuit breaker, and account management for every AI provider"
        badge={{ text: `${healthy}/${total} HEALTHY`, tone: "green" }}
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => setView("accounts")}
            className="h-8 gap-1.5 border-[var(--noc-border)] bg-transparent px-3 text-[11px] font-semibold text-[var(--muted-foreground)] hover:border-[var(--noc-cyan)]/40 hover:bg-transparent hover:text-[var(--noc-cyan)]"
          >
            <ServerCog className="h-3.5 w-3.5" />
            Manage accounts
          </Button>
        }
      />

      {/* ===== stats row ===== */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatMini label="Total Providers" value={`${total}`} icon={Server} />
        <StatMini label="Healthy" value={`${healthy}`} tone="var(--noc-green)" icon={ShieldAlert} />
        <StatMini
          label="Degraded"
          value={`${degraded}`}
          tone={degraded > 0 ? "var(--noc-amber)" : "var(--noc-green)"}
          icon={Gauge}
        />
        <StatMini label="Total Accounts" value={`${totalAccounts}`} tone="var(--noc-cyan)" icon={ServerCog} />
      </div>

      {/* ===== provider grid ===== */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {providers.map((p) => (
          <ProviderCard key={p.id} provider={p} />
        ))}
      </div>
    </div>
  );
}

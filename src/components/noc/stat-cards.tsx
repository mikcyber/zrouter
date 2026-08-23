"use client";

import { useNoc } from "@/lib/noc/store";
import { AnimatedNumber } from "./animated-number";
import { Activity, Coins, DollarSign, Percent, Zap } from "lucide-react";

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  trend?: string;
  trendUp?: boolean;
  accent: string;
}

function StatCard({ label, value, icon, trend, trendUp, accent }: StatCardProps) {
  return (
    <div className="noc-panel noc-fade-up relative overflow-hidden p-4">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <span
            className="grid h-7 w-7 place-items-center rounded-md"
            style={{ backgroundColor: `color-mix(in oklch, ${accent} 14%, transparent)`, color: accent }}
          >
            {icon}
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
            {label}
          </span>
        </div>
        {trend && (
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
              trendUp
                ? "bg-[var(--noc-green)]/15 text-[var(--noc-green)]"
                : "bg-[var(--noc-red)]/15 text-[var(--noc-red)]"
            }`}
          >
            {trend}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div className="font-mono text-[24px] font-bold tabular-nums leading-none text-white">{value}</div>
      </div>
    </div>
  );
}

export function StatCards() {
  const { requests, tokens, savedPct, cost, successPct } = useNoc();

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <StatCard
        label="Requests"
        value={<AnimatedNumber value={requests} />}
        icon={<Activity className="h-4 w-4" />}
        accent="var(--noc-cyan)"
      />
      <StatCard
        label="Tokens"
        value={<AnimatedNumber value={tokens} format="compact" decimals={1} />}
        icon={<Zap className="h-4 w-4" />}
        accent="var(--noc-violet)"
      />
      <StatCard
        label="Saved"
        value={
          savedPct === null ? (
            <span className="text-[20px] text-[var(--muted-foreground)]">—</span>
          ) : (
            <>
              <AnimatedNumber value={savedPct} decimals={1} />
              <span className="text-[14px] text-[var(--muted-foreground)]">%</span>
            </>
          )
        }
        icon={<Percent className="h-4 w-4" />}
        accent="var(--noc-green)"
      />
      <StatCard
        label="Cost"
        value={<AnimatedNumber value={cost} format="currency" decimals={2} />}
        icon={<DollarSign className="h-4 w-4" />}
        accent="var(--noc-amber)"
      />
      <StatCard
        label="Success"
        value={
          <>
            <AnimatedNumber value={successPct} decimals={1} />
            <span className="text-[14px] text-[var(--muted-foreground)]">%</span>
          </>
        }
        icon={<Coins className="h-4 w-4" />}
        accent="var(--noc-green)"
      />
    </div>
  );
}

"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  DollarSign,
  TrendingDown,
  Lightbulb,
  Zap,
  Database,
  ArrowRight,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { useNoc } from "@/lib/noc/store";
import { COST_SERIES, MODELS, CLIENTS, healthColor } from "@/lib/noc/mock-data";
import { AnimatedNumber } from "@/components/noc/animated-number";
import { Button } from "@/components/ui/button";

// ----- derived series -----

const SAVINGS_PCT = 76;

const dailySeries = COST_SERIES.map((v, i) => ({
  day: `D${i + 1}`,
  actual: +v.toFixed(2),
  withoutRouter: +(v / (1 - SAVINGS_PCT / 100)).toFixed(2),
}));

const costByModel = [
  { name: "Claude Opus", cost: 2.1, modelId: "claude-opus" },
  { name: "GPT Codex", cost: 0.9, modelId: "gpt-codex" },
  { name: "Gemini Pro", cost: 0.4, modelId: "gemini-pro" },
  { name: "DeepSeek V3", cost: 0.05, modelId: "deepseek" },
  { name: "qwen3-coder", cost: 0, modelId: "ollama" },
];

const totalModelCost = costByModel.reduce((a, b) => a + b.cost, 0);

const costByClient = CLIENTS.map((c) => ({
  name: c.name,
  cost: c.cost,
  pct: (c.cost / CLIENTS.reduce((a, b) => a + b.cost, 0)) * 100,
})).sort((a, b) => b.cost - a.cost);

const maxClientCost = Math.max(...costByClient.map((c) => c.cost));

const recommendations = [
  {
    icon: Zap,
    title: "Downgrade simple requests to Gemini Flash",
    desc: "2,381 simple requests hit Claude Opus this month. Gemini Flash can handle ~71% of them at $0.75/M.",
    saving: 18.4,
    tone: "var(--noc-green)",
    actionLabel: "Apply rule",
  },
  {
    icon: ArrowRight,
    title: "Route long-context (>100K) to Gemini Pro",
    desc: "9 long-context requests ran on Claude Opus. Gemini Pro has 2M context window at 4.3× lower cost.",
    saving: 4.2,
    tone: "var(--noc-cyan)",
    actionLabel: "Apply rule",
  },
  {
    icon: Database,
    title: "Enable semantic cache (similarity 0.92)",
    desc: "28.7% of requests are already exact-match cache hits. Semantic caching catches near-duplicates for ~7% more.",
    saving: 7.81,
    tone: "var(--noc-amber)",
    actionLabel: "Enable",
  },
];

// ----- chart tooltip -----

function ChartTooltip({ active, payload, label, prefix }: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
  prefix?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="noc-panel rounded-md border border-[var(--noc-border)] px-2.5 py-1.5 shadow-lg">
      <div className="mb-1 font-mono text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
        {label}
      </div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-[10px]">
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-white/70">{p.name}</span>
          <span className="ml-auto font-mono font-bold text-white">
            {prefix}{p.value.toFixed(2)}
          </span>
        </div>
      ))}
    </div>
  );
}

// ----- main view -----

export function CostsView() {
  const cost = useNoc((s) => s.cost);
  const cacheHitPct = useNoc((s) => s.cacheHitPct);

  const withoutRouterTotal = +(cost / (1 - SAVINGS_PCT / 100)).toFixed(2);
  const savedTotal = +(withoutRouterTotal - cost).toFixed(2);

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={DollarSign}
        title="Cost Intelligence"
        subtitle="FinOps estimates — authoritative billing instrumentation is not connected"
        badge={{ text: "ESTIMATES", tone: "amber" }}
        actions={
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] font-medium text-white/80 hover:border-[var(--noc-cyan)]/30 hover:text-white"
          >
            Export unavailable
          </Button>
        }
      />

      <div className="rounded-md border border-[var(--noc-amber)]/30 bg-[var(--noc-amber)]/[0.06] px-3 py-2 text-[10px] leading-relaxed text-[var(--noc-amber)]">
        This page still contains illustrative cost series, model/client breakdowns, and recommendations. Do not use it as provider billing truth or execute its recommendations automatically.
      </div>

      {/* hero savings panel */}
      <div className="noc-panel noc-grid-bg relative overflow-hidden p-5">
        <div className="relative grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          {/* big numbers */}
          <div>
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-[var(--muted-foreground)]">
              <TrendingDown className="h-3.5 w-3.5 text-[var(--noc-green)]" />
              Monthly burn — router vs raw provider billing
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <div>
                <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
                  Without router
                </div>
                <div className="mt-1 font-mono text-[22px] font-bold text-white/40 line-through">
                  ${withoutRouterTotal.toFixed(2)}
                </div>
                <div className="mt-0.5 text-[9px] text-[var(--muted-foreground)]">projected</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
                  Actual
                </div>
                <div className="mt-1 font-mono text-[22px] font-bold text-white">
                  <AnimatedNumber value={cost} format="currency" decimals={2} />
                </div>
                <div className="mt-0.5 text-[9px] text-[var(--noc-cyan)]">router applied</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
                  Saved
                </div>
                <div className="mt-1 font-mono text-[22px] font-bold text-[var(--noc-green)]">
                  <AnimatedNumber value={savedTotal} format="currency" decimals={2} />
                </div>
                <div className="mt-0.5 text-[9px] text-[var(--noc-green)]">{SAVINGS_PCT}% reduction</div>
              </div>
            </div>

            {/* big progress bar */}
            <div className="mt-4">
              <div className="mb-1 flex items-center justify-between text-[10px]">
                <span className="text-[var(--muted-foreground)]">Savings progress</span>
                <span className="font-mono font-bold text-[var(--noc-green)]">{SAVINGS_PCT}%</span>
              </div>
              <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[var(--noc-green)] to-[var(--noc-cyan)]"
                  style={{ width: `${SAVINGS_PCT}%` }}
                />
                <div
                  className="absolute top-0 h-full border-r border-white/30"
                  style={{ left: `${SAVINGS_PCT}%` }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between text-[9px] text-[var(--muted-foreground)]">
                <span>0%</span>
                <span>target 80%</span>
                <span>100%</span>
              </div>
            </div>
          </div>

          {/* secondary stats */}
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            <div className="noc-panel-2 rounded-lg p-3">
              <div className="flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
                <Database className="h-3 w-3 text-[var(--noc-cyan)]" /> Cache hit rate
              </div>
              <div className="mt-1 font-mono text-[18px] font-bold text-[var(--noc-cyan)]">
                <AnimatedNumber value={cacheHitPct} decimals={1} />%
              </div>
              <div className="text-[9px] text-[var(--muted-foreground)]">28.7% of requests served from cache</div>
            </div>
            <div className="noc-panel-2 rounded-lg p-3">
              <div className="flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
                <DollarSign className="h-3 w-3 text-[var(--noc-green)]" /> Tokens avoided
              </div>
              <div className="mt-1 font-mono text-[18px] font-bold text-white">12.8M</div>
              <div className="text-[9px] text-[var(--muted-foreground)]">via RTK + headroom compression</div>
            </div>
          </div>
        </div>
      </div>

      {/* charts row */}
      <div className="grid gap-3 xl:grid-cols-2">
        {/* daily cost area chart */}
        <div className="noc-panel flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-bold tracking-wide text-white">DAILY COST — 24H</span>
            </div>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="flex items-center gap-1 text-[var(--noc-cyan)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-cyan)]" /> Actual
              </span>
              <span className="flex items-center gap-1 text-white/40">
                <span className="h-1.5 w-1.5 rounded-full bg-white/40" /> Without router
              </span>
            </div>
          </div>
          <div className="p-2">
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={dailySeries} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="costActual" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--noc-cyan)" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="var(--noc-cyan)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="costWithout" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity={0.12} />
                    <stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--noc-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                  axisLine={{ stroke: "var(--noc-border)" }}
                  tickLine={false}
                  interval={3}
                />
                <YAxis
                  tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v.toFixed(1)}`}
                  width={42}
                />
                <Tooltip content={<ChartTooltip prefix="$" />} />
                <Area
                  type="monotone"
                  dataKey="withoutRouter"
                  name="Without router"
                  stroke="rgba(255,255,255,0.35)"
                  strokeWidth={1.2}
                  strokeDasharray="4 3"
                  fill="url(#costWithout)"
                />
                <Area
                  type="monotone"
                  dataKey="actual"
                  name="Actual"
                  stroke="var(--noc-cyan)"
                  strokeWidth={2}
                  fill="url(#costActual)"
                  dot={false}
                  activeDot={{ r: 3, fill: "var(--noc-cyan)", stroke: "var(--noc-bg)", strokeWidth: 1 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* cost by model bar chart */}
        <div className="noc-panel flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
            <span className="text-[12px] font-bold tracking-wide text-white">COST BY MODEL</span>
            <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
              total ${totalModelCost.toFixed(2)}
            </span>
          </div>
          <div className="p-2">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={costByModel} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="var(--noc-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 9 }}
                  axisLine={{ stroke: "var(--noc-border)" }}
                  tickLine={false}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={50}
                />
                <YAxis
                  tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v.toFixed(1)}`}
                  width={42}
                />
                <Tooltip content={<ChartTooltip prefix="$" />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                <Bar dataKey="cost" name="Cost" radius={[3, 3, 0, 0]}>
                  {costByModel.map((m) => {
                    const model = MODELS.find((x) => x.id === m.modelId);
                    const color = model ? healthColor(model.health) : "var(--noc-cyan)";
                    return <Cell key={m.modelId} fill={color} fillOpacity={0.85} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* bottom row: cost by client + recommendations */}
      <div className="grid gap-3 xl:grid-cols-[1fr_1.4fr]">
        {/* cost by client */}
        <div className="noc-panel flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
            <span className="text-[12px] font-bold tracking-wide text-white">COST BY CLIENT</span>
            <span className="text-[10px] text-[var(--muted-foreground)]">{costByClient.length} clients</span>
          </div>
          <div className="space-y-2 p-4">
            {costByClient.map((c) => (
              <div key={c.name} className="flex items-center gap-3">
                <span className="w-20 shrink-0 truncate text-[11px] font-medium text-white/90">{c.name}</span>
                <div className="relative h-5 flex-1 overflow-hidden rounded bg-white/[0.04]">
                  <div
                    className="h-full rounded bg-gradient-to-r from-[var(--noc-cyan)]/60 to-[var(--noc-cyan)]"
                    style={{ width: `${(c.cost / maxClientCost) * 100}%` }}
                  />
                  <span className="absolute inset-0 flex items-center justify-end pr-2 font-mono text-[10px] font-bold text-white">
                    ${c.cost.toFixed(2)}
                  </span>
                </div>
                <span className="w-10 shrink-0 text-right font-mono text-[10px] text-[var(--muted-foreground)]">
                  {c.pct.toFixed(0)}%
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* recommendations */}
        <div className="noc-panel flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Lightbulb className="h-3.5 w-3.5 text-[var(--noc-amber)]" />
              <span className="text-[12px] font-bold tracking-wide text-white">COST RECOMMENDATIONS</span>
            </div>
            <span className="text-[10px] text-[var(--muted-foreground)]">
              est.{" "}
              <span className="font-mono font-bold text-[var(--noc-green)]">
                ${recommendations.reduce((a, b) => a + b.saving, 0).toFixed(2)}/mo
              </span>{" "}
              recoverable
            </span>
          </div>
          <div className="grid gap-2 p-3 sm:grid-cols-1">
            {recommendations.map((r) => {
              const Icon = r.icon;
              return (
                <div
                  key={r.title}
                  className="noc-panel-2 flex items-start gap-3 rounded-lg p-3 transition-colors hover:border-[var(--noc-cyan)]/25"
                  style={{ borderLeft: `2px solid ${r.tone}` }}
                >
                  <span
                    className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md"
                    style={{
                      backgroundColor: `color-mix(in oklch, ${r.tone} 14%, transparent)`,
                      color: r.tone,
                    }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-[12px] font-bold text-white">{r.title}</h4>
                      <span className="shrink-0 font-mono text-[13px] font-bold text-[var(--noc-green)]">
                        +${r.saving.toFixed(2)}/mo
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-[var(--muted-foreground)]">{r.desc}</p>
                    <button
                      className="mt-1.5 inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold transition-colors"
                      style={{
                        borderColor: `color-mix(in oklch, ${r.tone} 35%, transparent)`,
                        backgroundColor: `color-mix(in oklch, ${r.tone} 10%, transparent)`,
                        color: r.tone,
                      }}
                    >
                      {r.actionLabel}
                      <ArrowRight className="h-2.5 w-2.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

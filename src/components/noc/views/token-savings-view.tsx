"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  Coins,
  TrendingDown,
  Loader2,
  Info,
  Database,
  Layers,
  Scissors,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { AnimatedNumber } from "@/components/noc/animated-number";
import { useToast } from "@/hooks/use-toast";

/* ---------------- types ---------------- */

interface PerModel {
  model: string;
  original: number;
  actual: number;
  saved: number;
  requests: number;
}

interface HourlyBucket {
  saved: number;
  requests: number;
}

interface TokenSavingsResponse {
  compressionRatio: number;
  originalInputTokens: number;
  actualInputTokens: number;
  savedTokens: number;
  savingsPct: number;
  estCostSaved: number;
  totalRequests: number;
  perModel: PerModel[];
  hourlySeries: HourlyBucket[];
}

/* ---------------- colors ---------------- */

const MODEL_COLORS = [
  "var(--noc-cyan)",
  "var(--noc-green)",
  "var(--noc-amber)",
  "var(--noc-violet)",
  "var(--noc-red)",
];

/* ---------------- helpers ---------------- */

function fmtHour(i: number): string {
  // hourlySeries is an array indexed from oldest→newest (24 buckets, last 24h)
  const d = new Date(Date.now() - (23 - i) * 3600_000);
  const hh = String(d.getHours()).padStart(2, "0");
  return `${hh}:00`;
}

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return `${Math.round(n)}`;
}

/* ---------------- tooltips ---------------- */

function SavedTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: number;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="noc-panel rounded-md border border-[var(--noc-border)] px-2.5 py-1.5 shadow-lg">
      <div className="mb-1 font-mono text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
        {typeof label === "number" ? fmtHour(label) : ""}
      </div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-[10px]">
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-white/70">{p.name}</span>
          <span className="ml-auto font-mono font-bold text-white">
            {Math.round(p.value).toLocaleString("en-US")}
          </span>
        </div>
      ))}
    </div>
  );
}

function ModelTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; payload: PerModel }>;
}) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="noc-panel rounded-md border border-[var(--noc-border)] px-2.5 py-1.5 shadow-lg">
      <div className="text-[11px] font-bold text-white">{p.model}</div>
      <div className="mt-1 space-y-0.5 font-mono text-[10px]">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
          <span className="text-white/70">original</span>
          <span className="ml-auto text-white">{fmtCompact(p.original)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-cyan)]" />
          <span className="text-white/70">actual</span>
          <span className="ml-auto text-white">{fmtCompact(p.actual)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-green)]" />
          <span className="text-white/70">saved</span>
          <span className="ml-auto font-bold text-[var(--noc-green)]">{fmtCompact(p.saved)}</span>
        </div>
        <div className="mt-1 border-t border-[var(--noc-border)] pt-1 text-[var(--muted-foreground)]">
          {p.requests.toLocaleString("en-US")} requests
        </div>
      </div>
    </div>
  );
}

/* ---------------- chart panel ---------------- */

function ChartPanel({
  title,
  right,
  children,
}: {
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="noc-panel flex flex-col">
      <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
        <span className="text-[12px] font-bold tracking-wide text-white">{title}</span>
        {right}
      </div>
      <div className="p-2">{children}</div>
    </div>
  );
}

/* ---------------- main view ---------------- */

export function TokenSavingsView() {
  const { toast } = useToast();
  const [data, setData] = useState<TokenSavingsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/gateway/token-savings", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: TokenSavingsResponse = await res.json();
      setData(json);
    } catch (e) {
      toast({
        title: "Failed to load token savings",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const initialLoad = window.setTimeout(fetchData, 0);
    return () => window.clearTimeout(initialLoad);
  }, [fetchData]);

  // poll every 10s (silent)
  useEffect(() => {
    const t = setInterval(() => {
      fetch("/api/gateway/token-savings", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((json: TokenSavingsResponse) => setData(json))
        .catch(() => {
          /* swallow polling errors */
        });
    }, 10000);
    return () => clearInterval(t);
  }, []);

  // derived series with hour labels
  const hourlyChart = useMemo(() => {
    if (!data?.hourlySeries) return [];
    return data.hourlySeries.map((b, i) => ({
      hour: fmtHour(i),
      idx: i,
      saved: b.saved,
      requests: b.requests,
    }));
  }, [data]);

  const perModelChart = useMemo(() => {
    if (!data?.perModel) return [];
    return data.perModel.slice(0, 8); // top 8 by saved
  }, [data]);

  // compression split: actual (cyan) + saved (green)
  const actualPct = data ? 100 - data.savingsPct : 63;
  const savedPct = data ? data.savingsPct : 37;

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Coins}
        title="Token Savings"
        subtitle="RTK + Headroom prompt compression analytics"
        badge={{ text: "RTK -40%", tone: "green" }}
      />

      {loading && !data ? (
        <div className="noc-panel grid place-items-center py-20 text-[12px] text-[var(--muted-foreground)]">
          <Loader2 className="mb-2 h-5 w-5 animate-spin text-[var(--noc-green)]" />
          Loading compression analytics…
        </div>
      ) : (
        <>
          {/* hero panel */}
          <div className="noc-panel noc-grid-bg relative overflow-hidden p-5">
            <div className="relative grid gap-4 lg:grid-cols-[1.5fr_1fr]">
              {/* big numbers */}
              <div>
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-[var(--muted-foreground)]">
                  <TrendingDown className="h-3.5 w-3.5 text-[var(--noc-green)]" />
                  Prompt compression — RTK + Headroom engine
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
                      Original Input
                    </div>
                    <div className="mt-1 font-mono text-[18px] font-bold text-white/40 line-through">
                      <AnimatedNumber value={data?.originalInputTokens ?? 0} format="compact" decimals={1} />
                    </div>
                    <div className="mt-0.5 text-[9px] text-[var(--muted-foreground)]">before compression</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
                      Actual Input
                    </div>
                    <div className="mt-1 font-mono text-[18px] font-bold text-white">
                      <AnimatedNumber value={data?.actualInputTokens ?? 0} format="compact" decimals={1} />
                    </div>
                    <div className="mt-0.5 text-[9px] text-[var(--noc-cyan)]">sent to provider</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
                      Saved Tokens
                    </div>
                    <div className="mt-1 font-mono text-[22px] font-bold text-[var(--noc-green)]">
                      <AnimatedNumber value={data?.savedTokens ?? 0} format="compact" decimals={1} />
                    </div>
                    <div className="mt-0.5 text-[9px] text-[var(--noc-green)]">avoided</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
                      Est. Cost Saved
                    </div>
                    <div className="mt-1 font-mono text-[22px] font-bold text-[var(--noc-green)]">
                      <AnimatedNumber value={data?.estCostSaved ?? 0} format="currency" decimals={2} />
                    </div>
                    <div className="mt-0.5 text-[9px] text-[var(--muted-foreground)]">@ $3/M blended</div>
                  </div>
                </div>

                {/* compression ratio visualization */}
                <div className="mt-5">
                  <div className="mb-1 flex items-center justify-between text-[10px]">
                    <span className="text-[var(--muted-foreground)]">Compression ratio</span>
                    <span className="font-mono font-bold text-[var(--noc-green)]">
                      {savedPct.toFixed(1)}% saved
                    </span>
                  </div>
                  <div className="relative flex h-4 w-full overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full bg-gradient-to-r from-[var(--noc-cyan)]/80 to-[var(--noc-cyan)]"
                      style={{ width: `${actualPct}%` }}
                    />
                    <div
                      className="h-full bg-gradient-to-r from-[var(--noc-green)]/80 to-[var(--noc-green)]"
                      style={{ width: `${savedPct}%` }}
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[9px]">
                    <span className="flex items-center gap-1 text-[var(--noc-cyan)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-cyan)]" />
                      {actualPct.toFixed(1)}% actual
                    </span>
                    <span className="flex items-center gap-1 text-[var(--noc-green)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-green)]" />
                      {savedPct.toFixed(1)}% saved
                    </span>
                  </div>
                </div>
              </div>

              {/* secondary stats */}
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
                <div className="noc-panel-2 rounded-lg p-3">
                  <div className="flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
                    <Scissors className="h-3 w-3 text-[var(--noc-green)]" /> Savings Rate
                  </div>
                  <div className="mt-1 font-mono text-[20px] font-bold text-[var(--noc-green)]">
                    <AnimatedNumber value={data?.savingsPct ?? 0} decimals={1} />%
                  </div>
                  <div className="text-[9px] text-[var(--muted-foreground)]">
                    of original prompt tokens
                  </div>
                </div>
                <div className="noc-panel-2 rounded-lg p-3">
                  <div className="flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
                    <Database className="h-3 w-3 text-[var(--noc-cyan)]" /> Requests Compressed
                  </div>
                  <div className="mt-1 font-mono text-[20px] font-bold text-white">
                    <AnimatedNumber value={data?.totalRequests ?? 0} format="compact" decimals={1} />
                  </div>
                  <div className="text-[9px] text-[var(--muted-foreground)]">non-error requests</div>
                </div>
              </div>
            </div>
          </div>

          {/* charts row */}
          <div className="grid gap-3 xl:grid-cols-2">
            {/* hourly saved area chart */}
            <ChartPanel
              title="TOKENS SAVED — 24H"
              right={
                <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
                  {data ? fmtCompact(data.savedTokens) : "—"} total
                </span>
              }
            >
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart
                  data={hourlyChart}
                  margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="savedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--noc-green)" stopOpacity={0.55} />
                      <stop offset="100%" stopColor="var(--noc-green)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--noc-border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="hour"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                    axisLine={{ stroke: "var(--noc-border)" }}
                    tickLine={false}
                    interval={Math.max(1, Math.floor(hourlyChart.length / 8))}
                    minTickGap={20}
                  />
                  <YAxis
                    tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={fmtCompact}
                    width={42}
                  />
                  <Tooltip content={<SavedTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="saved"
                    name="Tokens Saved"
                    stroke="var(--noc-green)"
                    strokeWidth={2}
                    fill="url(#savedGrad)"
                    dot={false}
                    activeDot={{ r: 3, fill: "var(--noc-green)", stroke: "var(--noc-bg)", strokeWidth: 1 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartPanel>

            {/* per-model bar chart */}
            <ChartPanel
              title="SAVINGS BY MODEL"
              right={
                <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
                  {data?.perModel?.length ?? 0} models
                </span>
              }
            >
              {perModelChart.length === 0 ? (
                <div className="grid h-[220px] place-items-center text-[11px] text-[var(--muted-foreground)]">
                  No per-model savings yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart
                    data={perModelChart}
                    margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                  >
                    <CartesianGrid stroke="var(--noc-border)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="model"
                      tick={{ fill: "var(--muted-foreground)", fontSize: 9 }}
                      axisLine={{ stroke: "var(--noc-border)" }}
                      tickLine={false}
                      interval={0}
                      angle={-20}
                      textAnchor="end"
                      height={56}
                    />
                    <YAxis
                      tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={fmtCompact}
                      width={42}
                    />
                    <Tooltip content={<ModelTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                    <Bar dataKey="saved" name="Saved" radius={[3, 3, 0, 0]}>
                      {perModelChart.map((_, i) => (
                        <Cell key={i} fill={MODEL_COLORS[i % MODEL_COLORS.length]} fillOpacity={0.85} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartPanel>
          </div>

          {/* info panel — RTK + Headroom explainer */}
          <div className="noc-panel flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-[var(--noc-cyan)]" />
                <span className="text-[12px] font-bold tracking-wide text-white">
                  HOW IT WORKS — RTK + HEADROOM
                </span>
              </div>
              <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
                prompt-compression engine
              </span>
            </div>
            <div className="grid gap-3 p-4 md:grid-cols-2">
              <div className="noc-panel-2 rounded-lg p-3.5">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-md bg-[var(--noc-cyan)]/12 text-[var(--noc-cyan)]">
                    <Layers className="h-3.5 w-3.5" />
                  </span>
                  <h4 className="text-[12px] font-bold text-white">RTK — Request Token Kompressor</h4>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
                  RTK compresses prompts before they reach providers by removing redundant context,
                  deduplicating tool definitions, and trimming system prompts. Each transformation
                  is logged with before/after token counts so savings are auditable per request.
                </p>
                <div className="mt-2.5 flex items-center gap-2 text-[10px]">
                  <span className="rounded bg-[var(--noc-cyan)]/12 px-1.5 py-0.5 font-mono font-bold text-[var(--noc-cyan)]">
                    {data ? (100 - data.savingsPct).toFixed(0) : 63}% sent
                  </span>
                  <span className="text-[var(--muted-foreground)]">→ provider billing</span>
                </div>
              </div>

              <div className="noc-panel-2 rounded-lg p-3.5">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-md bg-[var(--noc-green)]/12 text-[var(--noc-green)]">
                    <Scissors className="h-3.5 w-3.5" />
                  </span>
                  <h4 className="text-[12px] font-bold text-white">Headroom — Context Trimmer</h4>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
                  Headroom safely reduces context window usage without losing semantic fidelity. It
                  preserves critical instructions, recent turns, and tool signatures while pruning
                  stale context that would not change the model&rsquo;s output.
                </p>
                <div className="mt-2.5 flex items-center gap-2 text-[10px]">
                  <span className="rounded bg-[var(--noc-green)]/12 px-1.5 py-0.5 font-mono font-bold text-[var(--noc-green)]">
                    {data ? data.savingsPct.toFixed(0) : 37}% saved
                  </span>
                  <span className="text-[var(--muted-foreground)]">→ cheaper, faster inference</span>
                </div>
              </div>
            </div>

            {/* callout footer */}
            <div className="border-t border-[var(--noc-border)] px-4 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                <span className="text-[var(--muted-foreground)]">
                  Cumulative impact across{" "}
                  <span className="font-mono font-bold text-white">
                    {data?.totalRequests.toLocaleString("en-US") ?? 0}
                  </span>{" "}
                  compressed requests
                </span>
                <span className="font-mono text-[var(--noc-green)]">
                  est.{" "}
                  <span className="font-bold">
                    <AnimatedNumber value={data?.estCostSaved ?? 0} format="currency" decimals={2} />
                  </span>{" "}
                  saved
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Loader2, Activity, Zap, DollarSign, Clock, AlertTriangle } from "lucide-react";
import { ViewHeader } from "./view-header";
import { AnimatedNumber } from "@/components/noc/animated-number";
import { useToast } from "@/hooks/use-toast";

/* ---------------- types ---------------- */

interface TimeBucket {
  time: string; // YYYY-MM-DDTHH
  requests: number;
  tokens: number;
  cost: number;
  errors: number;
}

interface ModelShare {
  model: string;
  requests: number;
  tokens: number;
  cost: number;
}

interface TaskDist {
  task: string;
  count: number;
}

interface StatusDist {
  status: string;
  count: number;
}

interface Totals {
  requests: number;
  tokens: number;
  cost: number;
  avgLatency: number;
  errorRate: number;
}

interface AnalyticsResponse {
  hours: number;
  timeSeries: TimeBucket[];
  modelShare: ModelShare[];
  taskDistribution: TaskDist[];
  statusDistribution: StatusDist[];
  totals: Totals;
}

type RangeKey = "6h" | "24h" | "7d";

const RANGES: { key: RangeKey; label: string; hours: number }[] = [
  { key: "6h", label: "6h", hours: 6 },
  { key: "24h", label: "24h", hours: 24 },
  { key: "7d", label: "7d", hours: 168 },
];

/* ---------------- colors ---------------- */

const NOC_COLORS = [
  "var(--noc-cyan)",
  "var(--noc-green)",
  "var(--noc-amber)",
  "var(--noc-violet)",
  "var(--noc-red)",
];

const STATUS_COLORS: Record<string, string> = {
  ok: "var(--noc-green)",
  fallback: "var(--noc-amber)",
  cached: "var(--noc-cyan)",
  error: "var(--noc-red)",
};

/* ---------------- helpers ---------------- */

function fmtHour(iso: string): string {
  // YYYY-MM-DDTHH
  const d = new Date(iso + ":00:00Z");
  if (Number.isNaN(d.getTime())) return iso;
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mo = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${mo}/${dd} ${hh}:00`;
}

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return `${Math.round(n)}`;
}

/* ---------------- chart tooltip ---------------- */

function ChartTooltip({
  active,
  payload,
  label,
  prefix,
  isInt,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
  prefix?: string;
  isInt?: boolean;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="noc-panel rounded-md border border-[var(--noc-border)] px-2.5 py-1.5 shadow-lg">
      <div className="mb-1 font-mono text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
        {label ? fmtHour(label) : ""}
      </div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-[10px]">
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-white/70">{p.name}</span>
          <span className="ml-auto font-mono font-bold text-white">
            {prefix}
            {isInt ? Math.round(p.value).toLocaleString("en-US") : p.value.toFixed(2)}
          </span>
        </div>
      ))}
    </div>
  );
}

function PieTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; payload: { model: string; requests: number; pct: number } }>;
}) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  return (
    <div className="noc-panel rounded-md border border-[var(--noc-border)] px-2.5 py-1.5 shadow-lg">
      <div className="text-[11px] font-bold text-white">{p.payload.model}</div>
      <div className="mt-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
        <span className="text-[var(--noc-cyan)]">{p.payload.requests.toLocaleString("en-US")}</span> req
        {" · "}
        <span className="text-white">{p.payload.pct.toFixed(1)}%</span>
      </div>
    </div>
  );
}

/* ---------------- stat card ---------------- */

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: typeof Activity;
  label: string;
  value: React.ReactNode;
  sub?: string;
  tone: string;
}) {
  return (
    <div className="noc-panel flex items-start gap-3 p-3.5">
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-md"
        style={{
          backgroundColor: `color-mix(in oklch, ${tone} 14%, transparent)`,
          color: tone,
        }}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
          {label}
        </div>
        <div
          className="mt-0.5 font-mono text-[20px] font-bold leading-none tabular-nums"
          style={{ color: tone }}
        >
          {value}
        </div>
        {sub && <div className="mt-1 text-[9.5px] text-[var(--muted-foreground)]">{sub}</div>}
      </div>
    </div>
  );
}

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

export function AnalyticsView() {
  const { toast } = useToast();
  const [range, setRange] = useState<RangeKey>("24h");
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const hours = useMemo(() => RANGES.find((r) => r.key === range)?.hours ?? 24, [range]);

  const fetchAnalytics = useCallback(
    async (h: number) => {
      setLoading(true);
      try {
        const res = await fetch(`/api/gateway/analytics?hours=${h}`, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: AnalyticsResponse = await res.json();
        setData(json);
      } catch (e) {
        toast({
          title: "Failed to load analytics",
          description: e instanceof Error ? e.message : "Unknown error",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    },
    [toast],
  );

  // initial + on range change
  useEffect(() => {
    const initialLoad = window.setTimeout(() => fetchAnalytics(hours), 0);
    return () => window.clearTimeout(initialLoad);
  }, [hours, fetchAnalytics]);

  // poll every 10s for current range
  useEffect(() => {
    const t = setInterval(() => {
      // silent refetch (no loading spinner)
      fetch(`/api/gateway/analytics?hours=${hours}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((json: AnalyticsResponse) => setData(json))
        .catch(() => {
          /* swallow polling errors */
        });
    }, 10000);
    return () => clearInterval(t);
  }, [hours]);

  // derived: top models for pie (limit to 5, group rest as "other")
  const pieData = useMemo(() => {
    if (!data?.modelShare?.length) return [];
    const top = data.modelShare.slice(0, 5);
    const rest = data.modelShare.slice(5);
    const totalReq = data.modelShare.reduce((s, m) => s + m.requests, 0) || 1;
    const rows = top.map((m) => ({
      model: m.model,
      requests: m.requests,
      pct: (m.requests / totalReq) * 100,
    }));
    if (rest.length) {
      const restReq = rest.reduce((s, m) => s + m.requests, 0);
      rows.push({
        model: `other (${rest.length})`,
        requests: restReq,
        pct: (restReq / totalReq) * 100,
      });
    }
    return rows;
  }, [data]);

  const taskData = useMemo(
    () =>
      (data?.taskDistribution ?? [])
        .slice()
        .sort((a, b) => b.count - a.count)
        .map((t) => ({ task: t.task, count: t.count })),
    [data],
  );

  const statusData = useMemo(() => {
    const order = ["ok", "fallback", "cached", "error"];
    const map = new Map((data?.statusDistribution ?? []).map((s) => [s.status, s.count]));
    return order.map((st) => ({
      status: st,
      count: map.get(st) ?? 0,
      color: STATUS_COLORS[st] ?? "var(--noc-cyan)",
    }));
  }, [data]);

  const totals = data?.totals;

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={BarChart3}
        title="Analytics"
        subtitle="Traffic, token, and performance trends"
        badge={{ text: "LIVE", tone: "red" }}
        actions={
          <div className="flex items-center gap-1 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-0.5">
            {RANGES.map((r) => {
              const active = r.key === range;
              return (
                <button
                  key={r.key}
                  onClick={() => setRange(r.key)}
                  className="rounded px-2.5 py-1 text-[11px] font-semibold transition-all"
                  style={{
                    backgroundColor: active
                      ? "color-mix(in oklch, var(--noc-cyan) 18%, transparent)"
                      : "transparent",
                    color: active ? "var(--noc-cyan)" : "var(--muted-foreground)",
                  }}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        }
      />

      {/* 5 stat cards */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard
          icon={Activity}
          label="Requests"
          value={
            loading ? "—" : <AnimatedNumber value={totals?.requests ?? 0} format="compact" decimals={1} />
          }
          sub={`last ${range}`}
          tone="var(--noc-cyan)"
        />
        <StatCard
          icon={Zap}
          label="Tokens"
          value={
            loading ? "—" : <AnimatedNumber value={totals?.tokens ?? 0} format="compact" decimals={1} />
          }
          sub="input + output"
          tone="var(--noc-green)"
        />
        <StatCard
          icon={DollarSign}
          label="Cost"
          value={
            loading ? "—" : <AnimatedNumber value={totals?.cost ?? 0} format="currency" decimals={2} />
          }
          sub={`last ${range}`}
          tone="var(--noc-amber)"
        />
        <StatCard
          icon={Clock}
          label="Avg Latency"
          value={
            loading ? (
              "—"
            ) : (
              <>
                <AnimatedNumber value={totals?.avgLatency ?? 0} />
                <span className="ml-0.5 text-[12px] font-normal text-[var(--muted-foreground)]">ms</span>
              </>
            )
          }
          sub="across all req"
          tone="var(--noc-violet)"
        />
        <StatCard
          icon={AlertTriangle}
          label="Error Rate"
          value={
            loading ? (
              "—"
            ) : (
              <>
                <AnimatedNumber value={totals?.errorRate ?? 0} decimals={1} />%
              </>
            )
          }
          sub={totals && totals.errorRate > 1 ? "elevated" : "nominal"}
          tone={totals && totals.errorRate > 1 ? "var(--noc-red)" : "var(--noc-green)"}
        />
      </div>

      {loading && !data ? (
        <div className="noc-panel grid place-items-center py-20 text-[12px] text-[var(--muted-foreground)]">
          <Loader2 className="mb-2 h-5 w-5 animate-spin text-[var(--noc-cyan)]" />
          Loading analytics…
        </div>
      ) : (
        <>
          {/* row 1: requests over time (area + errors overlay) */}
          <ChartPanel
            title="REQUESTS OVER TIME"
            right={
              <div className="flex items-center gap-3 text-[10px]">
                <span className="flex items-center gap-1 text-[var(--noc-cyan)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-cyan)]" /> Requests
                </span>
                <span className="flex items-center gap-1 text-[var(--noc-red)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-red)]" /> Errors
                </span>
              </div>
            }
          >
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart
                data={data?.timeSeries ?? []}
                margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="anRequests" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--noc-cyan)" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="var(--noc-cyan)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--noc-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="time"
                  tickFormatter={fmtHour}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                  axisLine={{ stroke: "var(--noc-border)" }}
                  tickLine={false}
                  interval={Math.max(1, Math.floor((data?.timeSeries?.length ?? 1) / 8))}
                  minTickGap={20}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  width={36}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fill: "var(--noc-red)", fontSize: 9, fontFamily: "monospace" }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  width={28}
                />
                <Tooltip content={<ChartTooltip isInt />} />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="requests"
                  name="Requests"
                  stroke="var(--noc-cyan)"
                  strokeWidth={2}
                  fill="url(#anRequests)"
                  dot={false}
                  activeDot={{ r: 3, fill: "var(--noc-cyan)", stroke: "var(--noc-bg)", strokeWidth: 1 }}
                />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="errors"
                  name="Errors"
                  stroke="var(--noc-red)"
                  strokeWidth={1.5}
                  fill="transparent"
                  dot={false}
                  activeDot={{ r: 3, fill: "var(--noc-red)", stroke: "var(--noc-bg)", strokeWidth: 1 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartPanel>

          {/* row 2: tokens over time (bar) + model share (pie) */}
          <div className="grid gap-3 xl:grid-cols-2">
            <ChartPanel
              title="TOKENS OVER TIME"
              right={
                <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
                  {data ? fmtCompact(data.totals.tokens) : "—"} total
                </span>
              }
            >
              <ResponsiveContainer width="100%" height={220}>
                <BarChart
                  data={data?.timeSeries ?? []}
                  margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="anTokens" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--noc-cyan)" stopOpacity={1} />
                      <stop offset="100%" stopColor="var(--noc-cyan)" stopOpacity={0.3} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--noc-border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="time"
                    tickFormatter={fmtHour}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                    axisLine={{ stroke: "var(--noc-border)" }}
                    tickLine={false}
                    interval={Math.max(1, Math.floor((data?.timeSeries?.length ?? 1) / 8))}
                    minTickGap={20}
                  />
                  <YAxis
                    tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={fmtCompact}
                    width={42}
                  />
                  <Tooltip content={<ChartTooltip isInt />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                  <Bar dataKey="tokens" name="Tokens" fill="url(#anTokens)" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>

            <ChartPanel
              title="MODEL SHARE"
              right={
                <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
                  {data?.modelShare?.length ?? 0} models
                </span>
              }
            >
              {pieData.length === 0 ? (
                <div className="grid h-[220px] place-items-center text-[11px] text-[var(--muted-foreground)]">
                  No model usage in this window.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="requests"
                      nameKey="model"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={80}
                      paddingAngle={2}
                      stroke="var(--noc-bg)"
                      strokeWidth={2}
                    >
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={NOC_COLORS[i % NOC_COLORS.length]} fillOpacity={0.85} />
                      ))}
                    </Pie>
                    <Tooltip content={<PieTooltip />} />
                    <Legend
                      verticalAlign="middle"
                      align="right"
                      layout="vertical"
                      iconType="circle"
                      iconSize={8}
                      formatter={(value: string) => (
                        <span className="text-[10px] text-white/80">{value}</span>
                      )}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </ChartPanel>
          </div>

          {/* row 3: task distribution (horizontal bar) + status distribution (bar) */}
          <div className="grid gap-3 xl:grid-cols-2">
            <ChartPanel
              title="TASK DISTRIBUTION"
              right={
                <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
                  {taskData.length} task types
                </span>
              }
            >
              {taskData.length === 0 ? (
                <div className="grid h-[220px] place-items-center text-[11px] text-[var(--muted-foreground)]">
                  No tasks recorded in this window.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart
                    data={taskData}
                    layout="vertical"
                    margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                  >
                    <CartesianGrid stroke="var(--noc-border)" strokeDasharray="3 3" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="task"
                      tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                      axisLine={{ stroke: "var(--noc-border)" }}
                      tickLine={false}
                      width={90}
                    />
                    <Tooltip content={<ChartTooltip isInt />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                    <Bar dataKey="count" name="Count" fill="var(--noc-cyan)" radius={[0, 3, 3, 0]} fillOpacity={0.85} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartPanel>

            <ChartPanel
              title="STATUS DISTRIBUTION"
              right={
                <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
                  ok / fallback / cached / error
                </span>
              }
            >
              <ResponsiveContainer width="100%" height={220}>
                <BarChart
                  data={statusData}
                  margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                >
                  <CartesianGrid stroke="var(--noc-border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="status"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 10, fontFamily: "monospace" }}
                    axisLine={{ stroke: "var(--noc-border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    width={36}
                  />
                  <Tooltip content={<ChartTooltip isInt />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                  <Bar dataKey="count" name="Count" radius={[3, 3, 0, 0]}>
                    {statusData.map((s) => (
                      <Cell key={s.status} fill={s.color} fillOpacity={0.85} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>
          </div>
        </>
      )}
    </div>
  );
}

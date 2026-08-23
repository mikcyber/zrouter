"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  List,
  Search,
  Download,
  Loader2,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Database,
  Clock,
  ArrowRight,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ViewHeader } from "./view-header";
import { AnimatedNumber } from "@/components/noc/animated-number";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useNoc } from "@/lib/noc/store";
import { useToast } from "@/hooks/use-toast";

/* ---------------- types ---------------- */

type RequestStatus = "ok" | "fallback" | "cached" | "error";

interface GatewayRequest {
  id: string;
  time: string; // ISO
  clientName: string;
  taskType: string;
  modelRequested: string;
  modelRouted: string;
  inputTokens: number;
  outputTokens: number;
  cost: number;
  status: RequestStatus;
  latencyMs: number;
  note: string | null;
}

type FilterKey = "all" | RequestStatus;

/* ---------------- status meta ---------------- */

const STATUS_META: Record<RequestStatus, { color: string; label: string }> = {
  ok: { color: "var(--noc-green)", label: "OK" },
  fallback: { color: "var(--noc-amber)", label: "FALLBACK" },
  cached: { color: "var(--noc-cyan)", label: "CACHED" },
  error: { color: "var(--noc-red)", label: "ERROR" },
};

const STATUS_FILTERS: { key: FilterKey; label: string; color?: string }[] = [
  { key: "all", label: "All" },
  { key: "ok", label: "OK", color: "var(--noc-green)" },
  { key: "fallback", label: "Fallback", color: "var(--noc-amber)" },
  { key: "cached", label: "Cached", color: "var(--noc-cyan)" },
  { key: "error", label: "Error", color: "var(--noc-red)" },
];

/* ---------------- helpers ---------------- */

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return `${n}`;
}

function fmtCost(n: number): string {
  if (n <= 0) return "$0.0000";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${mo}-${da} ${hh}:${mm}:${ss}`;
}

function fmtHour(iso: string): string {
  // expects YYYY-MM-DDTHH format
  const d = new Date(iso + ":00:00Z");
  if (Number.isNaN(d.getTime())) return iso;
  const hh = String(d.getUTCHours()).padStart(2, "0");
  return `${hh}:00`;
}

/* ---------------- subcomponents ---------------- */

function StatusBadge({ status }: { status: RequestStatus }) {
  const s = STATUS_META[status];
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
      style={{
        backgroundColor: `color-mix(in oklch, ${s.color} 14%, transparent)`,
        color: s.color,
      }}
    >
      {status === "ok" && <CheckCircle2 className="h-2.5 w-2.5" />}
      {status === "error" && <AlertTriangle className="h-2.5 w-2.5" />}
      {status === "cached" && <Database className="h-2.5 w-2.5" />}
      {status === "fallback" && <ArrowRight className="h-2.5 w-2.5" />}
      {s.label}
    </span>
  );
}

function StatMini({
  label,
  value,
  tone,
  sub,
}: {
  label: string;
  value: React.ReactNode;
  tone?: string;
  sub?: string;
}) {
  return (
    <div className="noc-panel flex flex-col gap-1 p-3">
      <span className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
        {label}
      </span>
      <span
        className="font-mono text-[20px] font-bold leading-none tabular-nums"
        style={{ color: tone ?? "white" }}
      >
        {value}
      </span>
      {sub && <span className="text-[9px] text-[var(--muted-foreground)]">{sub}</span>}
    </div>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="noc-panel rounded-md border border-[var(--noc-border)] px-2.5 py-1.5 shadow-lg">
      <div className="mb-1 font-mono text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
        {label}
      </div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-[10px]">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: p.color }}
          />
          <span className="text-white/70">{p.name}</span>
          <span className="ml-auto font-mono font-bold text-white">
            {p.value.toLocaleString("en-US")}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ---------------- main view ---------------- */

export function RequestsView() {
  const setView = useNoc((s) => s.setView);
  const setSelectedModel = useNoc((s) => s.setSelectedModel);
  const setSelectedRequestId = useNoc((s) => s.setSelectedRequestId);
  const { toast } = useToast();

  const [requests, setRequests] = useState<GatewayRequest[]>([]);
  const [limit, setLimit] = useState(50);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // filters
  const [statusFilter, setStatusFilter] = useState<FilterKey>("all");
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [modelFilter, setModelFilter] = useState<string>("all");
  const [taskFilter, setTaskFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  // fetch
  const fetchRequests = useCallback(
    async (lim: number, more: boolean) => {
      if (more) setLoadingMore(true);
      else setLoading(true);
      try {
        const res = await fetch(`/api/gateway/requests?limit=${lim}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: GatewayRequest[] = await res.json();
        setRequests(data);
      } catch (e) {
        toast({
          title: "Failed to load requests",
          description: e instanceof Error ? e.message : "Unknown error",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    const initialLoad = window.setTimeout(() => fetchRequests(limit, false), 0);
    return () => window.clearTimeout(initialLoad);
  }, [limit, fetchRequests]);

  // unique dropdown options derived from loaded set
  const uniqueClients = useMemo(
    () => Array.from(new Set(requests.map((r) => r.clientName))).sort(),
    [requests],
  );
  const uniqueModels = useMemo(
    () => Array.from(new Set(requests.map((r) => r.modelRouted))).sort(),
    [requests],
  );
  const uniqueTasks = useMemo(
    () => Array.from(new Set(requests.map((r) => r.taskType))).sort(),
    [requests],
  );

  // filtered set
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (clientFilter !== "all" && r.clientName !== clientFilter) return false;
      if (modelFilter !== "all" && r.modelRouted !== modelFilter) return false;
      if (taskFilter !== "all" && r.taskType !== taskFilter) return false;
      if (q) {
        const hay = `${r.note ?? ""} ${r.modelRequested} ${r.modelRouted} ${r.clientName} ${r.taskType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, statusFilter, clientFilter, modelFilter, taskFilter, search]);

  // stats computed from the FULL loaded set (not filtered) — represents loaded window
  const stats = useMemo(() => {
    const total = requests.length;
    const ok = requests.filter((r) => r.status === "ok").length;
    const successPct = total ? (ok / total) * 100 : 0;
    const avgLatency = total
      ? Math.round(requests.reduce((s, r) => s + r.latencyMs, 0) / total)
      : 0;
    const totalCost = requests.reduce((s, r) => s + r.cost, 0);
    return { total, successPct, avgLatency, totalCost };
  }, [requests]);

  // status distribution for the loaded set (for pills)
  const statusCounts = useMemo(() => {
    const c: Record<RequestStatus, number> = {
      ok: 0,
      fallback: 0,
      cached: 0,
      error: 0,
    };
    for (const r of requests) c[r.status]++;
    return c;
  }, [requests]);

  // rolling sparkline of last 24 buckets by hour (from loaded set)
  const sparkData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of requests) {
      const key = r.time.slice(0, 13); // YYYY-MM-DDTHH
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    const sorted = [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
    return sorted.slice(-24).map(([time, count]) => ({ time, count }));
  }, [requests]);

  // load more
  const handleLoadMore = () => {
    if (limit >= 100) {
      toast({
        title: "Maximum reached",
        description: "Only the 100 most recent requests are available.",
      });
      return;
    }
    setLimit(Math.min(100, limit + 50));
  };

  // export CSV from filtered set
  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast({ title: "Nothing to export", description: "Filtered set is empty." });
      return;
    }
    const headers = [
      "time",
      "client",
      "task",
      "modelRequested",
      "modelRouted",
      "inputTokens",
      "outputTokens",
      "cost",
      "latencyMs",
      "status",
      "note",
    ];
    const escape = (v: string | number | null) => {
      const s = v === null ? "" : String(v);
      if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const rows = filtered.map((r) =>
      [
        r.time,
        r.clientName,
        r.taskType,
        r.modelRequested,
        r.modelRouted,
        r.inputTokens,
        r.outputTokens,
        r.cost,
        r.latencyMs,
        r.status,
        r.note ?? "",
      ]
        .map(escape)
        .join(","),
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `9router-requests-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast({
      title: "CSV exported",
      description: `${filtered.length} rows downloaded.`,
    });
  };

  // row click → inspector
  const handleRowClick = (r: GatewayRequest) => {
    // best-effort: select the routed model id if it matches a known id
    setSelectedModel(r.modelRouted);
    setSelectedRequestId(r.id);
    setView("prompt-inspector");
  };

  const resetFilters = () => {
    setStatusFilter("all");
    setClientFilter("all");
    setModelFilter("all");
    setTaskFilter("all");
    setSearch("");
  };

  const hasActiveFilters =
    statusFilter !== "all" ||
    clientFilter !== "all" ||
    modelFilter !== "all" ||
    taskFilter !== "all" ||
    search.trim() !== "";

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={List}
        title="Requests"
        subtitle="Every request the gateway has routed — searchable and filterable"
        badge={{
          text: `${stats.total.toLocaleString("en-US")} LOADED`,
          tone: "cyan",
        }}
        actions={
          <Button
            size="sm"
            variant="ghost"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="h-7 gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] font-medium text-white/80 hover:border-[var(--noc-cyan)]/30 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        }
      />

      {/* stat mini-cards */}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatMini
          label="Total Loaded"
          value={<AnimatedNumber value={stats.total} />}
          tone="white"
          sub="newest first"
        />
        <StatMini
          label="Success Rate"
          value={
            <>
              <AnimatedNumber value={stats.successPct} decimals={1} />%
            </>
          }
          tone="var(--noc-green)"
          sub={`${statusCounts.ok} ok`}
        />
        <StatMini
          label="Avg Latency"
          value={
            <>
              <AnimatedNumber value={stats.avgLatency} />
              <span className="ml-0.5 text-[12px] font-normal text-[var(--muted-foreground)]">ms</span>
            </>
          }
          tone="var(--noc-cyan)"
          sub="across loaded set"
        />
        <StatMini
          label="Total Cost"
          value={<AnimatedNumber value={stats.totalCost} format="currency" decimals={2} />}
          tone="var(--noc-amber)"
          sub="across loaded set"
        />
      </div>

      {/* mini sparkline of request rate */}
      {sparkData.length > 1 && (
        <div className="noc-panel">
          <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
            <span className="text-[12px] font-bold tracking-wide text-white">
              REQUEST RATE — LOADED WINDOW
            </span>
            <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
              {sparkData.length} hourly buckets
            </span>
          </div>
          <div className="p-2">
            <ResponsiveContainer width="100%" height={140}>
              <AreaChart data={sparkData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="reqSpark" x1="0" y1="0" x2="0" y2="1">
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
                  interval={Math.max(1, Math.floor(sparkData.length / 8))}
                />
                <YAxis
                  tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  width={36}
                />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="count"
                  name="Requests"
                  stroke="var(--noc-cyan)"
                  strokeWidth={2}
                  fill="url(#reqSpark)"
                  dot={false}
                  activeDot={{ r: 3, fill: "var(--noc-cyan)", stroke: "var(--noc-bg)", strokeWidth: 1 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* filter bar */}
      <div className="noc-panel flex flex-col gap-3 p-3">
        {/* status pills */}
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.key;
            const count =
              f.key === "all" ? stats.total : statusCounts[f.key as RequestStatus];
            const color = f.color;
            return (
              <button
                key={f.key}
                onClick={() => setStatusFilter(f.key)}
                className="group flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-all"
                style={{
                  borderColor: active && color ? color : "var(--noc-border)",
                  color: active && color ? color : active ? "white" : "var(--muted-foreground)",
                  backgroundColor:
                    active && color
                      ? `color-mix(in oklch, ${color} 14%, transparent)`
                      : "var(--noc-panel)",
                }}
              >
                {color && (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: color, opacity: active ? 1 : 0.5 }}
                  />
                )}
                {f.label}
                <span className="font-mono text-[10px] opacity-70">{count}</span>
              </button>
            );
          })}
        </div>

        {/* dropdowns + search */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Select value={clientFilter} onValueChange={setClientFilter}>
            <SelectTrigger className="h-8 w-full rounded-md border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] text-white">
              <SelectValue placeholder="Client" />
            </SelectTrigger>
            <SelectContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-white">
              <SelectItem value="all">All clients</SelectItem>
              {uniqueClients.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={modelFilter} onValueChange={setModelFilter}>
            <SelectTrigger className="h-8 w-full rounded-md border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] text-white">
              <SelectValue placeholder="Model" />
            </SelectTrigger>
            <SelectContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-white">
              <SelectItem value="all">All models</SelectItem>
              {uniqueModels.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={taskFilter} onValueChange={setTaskFilter}>
            <SelectTrigger className="h-8 w-full rounded-md border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] text-white">
              <SelectValue placeholder="Task" />
            </SelectTrigger>
            <SelectContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-white">
              <SelectItem value="all">All tasks</SelectItem>
              {uniqueTasks.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search note, model, client…"
              className="h-8 rounded-md border-[var(--noc-border)] bg-[var(--noc-panel-2)] pl-8 text-[11px] text-white placeholder:text-[var(--muted-foreground)]"
            />
          </div>
        </div>

        {/* filtered count + reset */}
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-[var(--muted-foreground)]">
            Showing{" "}
            <span className="font-mono font-bold text-white">{filtered.length}</span> of{" "}
            <span className="font-mono text-white">{stats.total}</span> loaded
            {hasActiveFilters && <span className="ml-1 text-[var(--noc-cyan)]">· filtered</span>}
          </span>
          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="font-semibold text-[var(--noc-cyan)] hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* table */}
      <div className="noc-panel flex flex-col">
        <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <List className="h-4 w-4 text-[var(--noc-cyan)]" />
            <span className="text-[12px] font-bold tracking-wide text-white">REQUEST LOG</span>
          </div>
          <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
            click row → inspector
          </span>
        </div>

        {/* header row (lg+) */}
        <div className="hidden grid-cols-[110px_1fr_0.7fr_1fr_1fr_56px_56px_60px_56px_72px_1fr] gap-2 border-b border-[var(--noc-border)] px-3 py-2 text-[9px] uppercase tracking-wide text-[var(--muted-foreground)] lg:grid">
          <span>Time</span>
          <span>Client</span>
          <span>Task</span>
          <span>Model Req</span>
          <span>Model Routed</span>
          <span className="text-right">In Tok</span>
          <span className="text-right">Out Tok</span>
          <span className="text-right">Cost</span>
          <span className="text-right">Lat</span>
          <span>Status</span>
          <span>Note</span>
        </div>

        <div className="noc-scroll max-h-[600px] flex-1 overflow-y-auto p-1.5">
          {loading ? (
            <div className="grid place-items-center py-16 text-[12px] text-[var(--muted-foreground)]">
              <Loader2 className="mb-2 h-5 w-5 animate-spin text-[var(--noc-cyan)]" />
              Loading requests…
            </div>
          ) : filtered.length === 0 ? (
            <div className="grid place-items-center py-16 text-[12px] text-[var(--muted-foreground)]">
              No requests match the current filters.
            </div>
          ) : (
            <div className="space-y-1">
              {filtered.map((r) => {
                const s = STATUS_META[r.status];
                return (
                  <button
                    key={r.id}
                    onClick={() => handleRowClick(r)}
                    className="noc-panel-2 group block w-full rounded-md px-3 py-2 text-left transition-colors hover:border-[var(--noc-cyan)]/30 hover:bg-[var(--noc-cyan)]/[0.03]"
                  >
                    {/* desktop grid */}
                    <div className="hidden grid-cols-[110px_1fr_0.7fr_1fr_1fr_56px_56px_60px_56px_72px_1fr] items-center gap-2 lg:grid">
                      <span className="flex items-center gap-1 font-mono text-[10px] text-[var(--muted-foreground)]">
                        <Clock className="h-2.5 w-2.5" />
                        {fmtTime(r.time)}
                      </span>
                      <span className="truncate text-[11.5px] font-semibold text-white">
                        {r.clientName}
                      </span>
                      <span className="truncate text-[11px] text-[var(--muted-foreground)]">
                        {r.taskType}
                      </span>
                      <span className="truncate text-[11px] text-white/70" title={r.modelRequested}>
                        {r.modelRequested}
                      </span>
                      <span className="flex min-w-0 items-center gap-1 text-[11px] text-white">
                        {r.status === "fallback" && (
                          <ArrowRight className="h-2.5 w-2.5 shrink-0" style={{ color: s.color }} />
                        )}
                        {r.status === "cached" && (
                          <Database className="h-2.5 w-2.5 shrink-0" style={{ color: s.color }} />
                        )}
                        <span className="truncate" title={r.modelRouted}>
                          {r.modelRouted}
                        </span>
                      </span>
                      <span className="text-right font-mono text-[10px] text-white/70">
                        {fmtTokens(r.inputTokens)}
                      </span>
                      <span className="text-right font-mono text-[10px] text-white/70">
                        {fmtTokens(r.outputTokens)}
                      </span>
                      <span className="text-right font-mono text-[10px] text-[var(--noc-amber)]/90">
                        {fmtCost(r.cost)}
                      </span>
                      <span className="text-right font-mono text-[10px] text-white/70">
                        {r.latencyMs}ms
                      </span>
                      <StatusBadge status={r.status} />
                      <span className="flex min-w-0 items-center gap-1 text-[10px] italic text-[var(--muted-foreground)]">
                        <span className="truncate">{r.note ?? "—"}</span>
                        <ChevronRight className="h-3 w-3 shrink-0 text-[var(--noc-cyan)] opacity-0 transition-opacity group-hover:opacity-100" />
                      </span>
                    </div>

                    {/* mobile stacked */}
                    <div className="lg:hidden">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-2.5 w-2.5 shrink-0 text-[var(--muted-foreground)]" />
                        <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
                          {fmtTime(r.time)}
                        </span>
                        <span className="truncate text-[12px] font-semibold text-white">
                          {r.clientName}
                        </span>
                        <span className="truncate text-[10px] text-[var(--muted-foreground)]">
                          · {r.taskType}
                        </span>
                        <span className="ml-auto shrink-0">
                          <StatusBadge status={r.status} />
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="flex min-w-0 items-center gap-1 text-[11px] text-white/85">
                          {r.status === "fallback" && (
                            <ArrowRight className="h-2.5 w-2.5 shrink-0" style={{ color: s.color }} />
                          )}
                          {r.status === "cached" && (
                            <Database className="h-2.5 w-2.5 shrink-0" style={{ color: s.color }} />
                          )}
                          <span className="truncate">{r.modelRouted}</span>
                        </span>
                        <span className="ml-auto shrink-0 font-mono text-[10px]">
                          <span className="text-white/60">{r.latencyMs}ms</span>
                          <span className="mx-1 text-[var(--noc-cyan)]/80">
                            {fmtTokens(r.inputTokens + r.outputTokens)}
                          </span>
                          <span className="text-[var(--noc-amber)]/80">{fmtCost(r.cost)}</span>
                        </span>
                      </div>
                      {r.note && (
                        <div className="mt-1 truncate text-[10px] italic text-[var(--muted-foreground)]">
                          ↳ {r.note}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* footer: load more */}
        <div className="flex items-center justify-between border-t border-[var(--noc-border)] px-4 py-2.5">
          <span className="text-[10px] text-[var(--muted-foreground)]">
            {stats.total >= 100
              ? "Maximum 100 requests loaded"
              : `Showing ${stats.total} of up to 100 recent`}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={handleLoadMore}
            disabled={loadingMore || stats.total >= 100}
            className="h-7 gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] font-medium text-white/80 hover:border-[var(--noc-cyan)]/30 hover:text-white"
          >
            {loadingMore ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5 rotate-180" />
            )}
            Load More
          </Button>
        </div>
      </div>
    </div>
  );
}

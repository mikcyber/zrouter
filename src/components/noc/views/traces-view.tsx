"use client";

import { useMemo, useState } from "react";
import {
  Route,
  ArrowRight,
  ArrowDown,
  CheckCircle2,
  AlertTriangle,
  Database,
  Clock,
  Cpu,
  Zap,
  Filter,
  Webhook,
  ShieldCheck,
  Server,
  CornerDownRight,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { useNoc } from "@/lib/noc/store";
import type { TrafficEvent } from "@/lib/noc/mock-data";
import { Badge } from "@/components/ui/badge";

// ----- phase types -----

interface TracePhase {
  t0: number; // start offset (ms)
  t1: number; // end offset (ms)
  label: string;
  detail: string;
  tone: "cyan" | "green" | "amber" | "red" | "violet" | "muted";
  icon: typeof Clock;
}

interface FallbackHop {
  model: string;
  outcome: "429" | "timeout" | "5xx" | "ok";
  detail: string;
}

// ----- trace builder -----

const TONE_COLOR: Record<TracePhase["tone"], string> = {
  cyan: "var(--noc-cyan)",
  green: "var(--noc-green)",
  amber: "var(--noc-amber)",
  red: "var(--noc-red)",
  violet: "var(--noc-violet)",
  muted: "var(--muted-foreground)",
};

function buildTrace(ev: TrafficEvent): {
  phases: TracePhase[];
  totalMs: number;
  cascade: FallbackHop[] | null;
} {
  // cached path is very short
  if (ev.status === "cached") {
    return {
      totalMs: 24,
      cascade: null,
      phases: [
        { t0: 0, t1: 4, label: "Client Request", detail: `${ev.client} → Gateway`, tone: "cyan", icon: Webhook },
        { t0: 4, t1: 18, label: "Cache Lookup", detail: `semantic match · score 0.97`, tone: "cyan", icon: Database },
        { t0: 18, t1: 24, label: "Cache Hit", detail: `served from cache · 0 upstream calls`, tone: "green", icon: CheckCircle2 },
      ],
    };
  }

  // fallback path — show full cascade
  const isFallback = ev.status === "fallback";
  const cascade: FallbackHop[] | null = isFallback
    ? [
        { model: "Claude Opus", outcome: "429", detail: "rate_limited (quota > 90%)" },
        { model: "Gemini Pro", outcome: "timeout", detail: "connection_timeout after 4s" },
        { model: ev.model, outcome: "ok", detail: "200 OK" },
      ]
    : null;

  const totalMs = ev.status === "error" ? 5012 : Math.max(ev.latency + 30, 1860);

  const phases: TracePhase[] = [
    { t0: 0, t1: 12, label: "Client Request", detail: `${ev.client} → Gateway`, tone: "cyan", icon: Webhook },
    { t0: 12, t1: 21, label: "Token Saver", detail: `RTK compressed 38,921 → 24,481 tokens (−37.1%)`, tone: "violet", icon: Zap },
    { t0: 21, t1: 24, label: "Task Classification", detail: `task=${ev.task.toLowerCase()} → routed`, tone: "cyan", icon: Cpu },
    { t0: 24, t1: 31, label: "Routing Decision", detail: `primary=${ev.model.toLowerCase().replace(/\s+/g, "-")} (quota 78%)`, tone: "cyan", icon: ShieldCheck },
    { t0: 31, t1: totalMs - 30, label: `${ev.model} Request`, detail: `POST /v1/messages · streaming`, tone: "green", icon: Server },
    { t0: totalMs - 30, t1: totalMs - 15, label: `${ev.model} Response`, detail: `200 OK · ${ev.tokens.toLocaleString("en-US")} tokens`, tone: "green", icon: CheckCircle2 },
    { t0: totalMs - 15, t1: totalMs - 5, label: "Response Translation", detail: `format translated to ${ev.client.toLowerCase()}`, tone: "muted", icon: ArrowRight },
    { t0: totalMs - 5, t1: totalMs, label: "Client Response", detail: `delivered · ${totalMs}ms total`, tone: "cyan", icon: Webhook },
  ];

  return { phases, totalMs, cascade };
}

// ----- components -----

function StatusPill({ status }: { status: TrafficEvent["status"] }) {
  const cfg: Record<TrafficEvent["status"], { color: string; label: string }> = {
    ok: { color: "var(--noc-green)", label: "OK" },
    fallback: { color: "var(--noc-amber)", label: "FALLBACK" },
    cached: { color: "var(--noc-cyan)", label: "CACHED" },
    error: { color: "var(--noc-red)", label: "ERROR" },
  };
  const c = cfg[status];
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold"
      style={{ backgroundColor: `color-mix(in oklch, ${c.color} 14%, transparent)`, color: c.color }}
    >
      {c.label}
    </span>
  );
}

function RequestSelector({
  traffic,
  selectedId,
  onSelect,
}: {
  traffic: TrafficEvent[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="noc-panel flex flex-col">
      <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Route className="h-3.5 w-3.5 text-[var(--noc-red)]" />
          <span className="text-[11px] font-bold tracking-wide text-white">RECENT REQUESTS</span>
          <span className="noc-pulse h-1.5 w-1.5 rounded-full bg-[var(--noc-red)] text-[var(--noc-red)]" />
        </div>
        <span className="text-[9px] text-[var(--muted-foreground)]">{traffic.length}</span>
      </div>
      <div className="noc-scroll max-h-[640px] flex-1 overflow-y-auto p-1.5">
        <div className="space-y-1">
          {traffic.map((t) => {
            const isSel = t.id === selectedId;
            return (
              <button
                key={t.id}
                onClick={() => onSelect(t.id)}
                className={`w-full rounded-md border px-2 py-1.5 text-left transition-colors ${
                  isSel
                    ? "border-[var(--noc-cyan)]/50 bg-[var(--noc-cyan)]/10 glow-cyan"
                    : "border-transparent bg-[var(--noc-panel-2)] hover:border-[var(--noc-cyan)]/25"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[9px] text-[var(--muted-foreground)]">{t.time}</span>
                  <span className="truncate text-[11px] font-semibold text-white/90">{t.client}</span>
                  <span className="ml-auto">
                    <StatusPill status={t.status} />
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-2 pl-0.5 text-[10px]">
                  <span className="truncate text-[var(--muted-foreground)]">→ {t.model}</span>
                  <span className="ml-auto font-mono text-[9px] text-white/50">{t.latency}ms</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function CascadeFlow({ cascade }: { cascade: FallbackHop[] }) {
  const toneFor = (o: FallbackHop["outcome"]) =>
    o === "ok" ? "var(--noc-green)" : o === "429" ? "var(--noc-amber)" : "var(--noc-red)";

  return (
    <div className="noc-panel-2 rounded-lg border-l-2 border-l-[var(--noc-amber)] p-3">
      <div className="mb-2 flex items-center gap-2 text-[10px] uppercase tracking-wide text-[var(--noc-amber)]">
        <AlertTriangle className="h-3 w-3" />
        Failure cascade — primary unavailable, retried through fallback chain
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {cascade.map((h, i) => {
          const c = toneFor(h.outcome);
          return (
            <div key={i} className="flex items-center gap-1.5">
              {i > 0 && <ArrowDown className="h-3 w-3 text-[var(--muted-foreground)]" />}
              <div
                className="flex items-center gap-1.5 rounded-md border px-2 py-1"
                style={{
                  borderColor: `color-mix(in oklch, ${c} 35%, transparent)`,
                  backgroundColor: `color-mix(in oklch, ${c} 8%, transparent)`,
                }}
              >
                <span className="text-[11px] font-semibold" style={{ color: c }}>
                  {h.model}
                </span>
                <span className="text-[10px]" style={{ color: c }}>
                  ↓ {h.outcome}
                </span>
                <span className="text-[9px] text-[var(--muted-foreground)]">· {h.detail}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TraceTimeline({ phases, totalMs }: { phases: TracePhase[]; totalMs: number }) {
  return (
    <div className="noc-panel flex flex-col">
      <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Clock className="h-3.5 w-3.5 text-[var(--noc-cyan)]" />
          <span className="text-[12px] font-bold tracking-wide text-white">TRACE TIMELINE</span>
        </div>
        <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
          total <span className="font-bold text-white">{totalMs.toLocaleString("en-US")}ms</span> · {phases.length} spans
        </span>
      </div>
      <div className="p-4">
        <div className="relative">
          {/* vertical spine */}
          <div className="absolute left-[60px] top-2 bottom-2 w-px bg-[var(--noc-border)]" />
          <div className="space-y-3">
            {phases.map((p, i) => {
              const color = TONE_COLOR[p.tone];
              const Icon = p.icon;
              const dur = p.t1 - p.t0;
              return (
                <div key={i} className="noc-fade-up relative flex items-start gap-3" style={{ animationDelay: `${i * 40}ms` }}>
                  {/* timestamp */}
                  <div className="w-[52px] shrink-0 pt-0.5 text-right">
                    <div className="font-mono text-[10px] font-bold text-white">{p.t0}ms</div>
                    <div className="font-mono text-[9px] text-[var(--muted-foreground)]">+{dur}ms</div>
                  </div>
                  {/* dot */}
                  <div className="relative z-10 mt-1">
                    <span
                      className="block h-2.5 w-2.5 rounded-full ring-2 ring-[var(--noc-panel)]"
                      style={{ backgroundColor: color, boxShadow: `0 0 8px -1px ${color}` }}
                    />
                  </div>
                  {/* content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Icon className="h-3 w-3" style={{ color }} />
                      <span className="text-[12px] font-semibold text-white">{p.label}</span>
                    </div>
                    <p className="mt-0.5 font-mono text-[10.5px] leading-relaxed text-[var(--muted-foreground)]">
                      {p.detail}
                    </p>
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

function SpanWaterfall({ phases, totalMs }: { phases: TracePhase[]; totalMs: number }) {
  const scale = (t: number) => (t / totalMs) * 100;
  return (
    <div className="noc-panel flex flex-col">
      <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-[var(--noc-violet)]" />
          <span className="text-[12px] font-bold tracking-wide text-white">SPAN WATERFALL</span>
        </div>
        <div className="flex items-center gap-3 text-[9px] text-[var(--muted-foreground)]">
          <span>0ms</span>
          <span>→</span>
          <span className="font-mono">{totalMs.toLocaleString("en-US")}ms</span>
        </div>
      </div>
      <div className="space-y-1 p-4">
        {/* time ruler */}
        <div className="mb-2 flex justify-between border-b border-[var(--noc-border)] pb-1 font-mono text-[9px] text-[var(--muted-foreground)]">
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <span key={f}>{Math.round(totalMs * f)}ms</span>
          ))}
        </div>
        {phases.map((p, i) => {
          const color = TONE_COLOR[p.tone];
          const left = scale(p.t0);
          const width = Math.max(0.5, scale(p.t1 - p.t0));
          return (
            <div key={i} className="flex items-center gap-2">
              <span className="w-32 shrink-0 truncate text-[10px] text-white/70">{p.label}</span>
              <div className="relative h-5 flex-1 overflow-hidden rounded bg-white/[0.03]">
                <div
                  className="absolute top-0 h-full rounded transition-all"
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    backgroundColor: color,
                    opacity: 0.85,
                    boxShadow: `0 0 6px -2px ${color}`,
                  }}
                />
                <span className="absolute top-0 flex h-full items-center px-1 font-mono text-[8px] font-bold text-[var(--noc-bg)]"
                  style={{ left: `${left}%`, width: `${width}%` }}>
                  {p.t1 - p.t0}ms
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ----- main view -----

export function TracesView() {
  const traffic = useNoc((s) => s.traffic);
  const [selectedId, setSelectedId] = useState<string>(traffic[0]?.id ?? "");

  const selected = useMemo(
    () => traffic.find((t) => t.id === selectedId) ?? traffic[0],
    [traffic, selectedId]
  );

  const trace = useMemo(() => (selected ? buildTrace(selected) : null), [selected]);

  if (!selected || !trace) {
    return (
      <div className="space-y-3">
        <ViewHeader
          icon={Route}
          title="Traces"
          subtitle="Distributed tracing — see exactly why a request landed on a model"
          badge={{ text: "LIVE", tone: "red" }}
        />
        <div className="noc-panel grid place-items-center p-12 text-[12px] text-[var(--muted-foreground)]">
          No traffic events to trace yet.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Route}
        title="Traces"
        subtitle="Distributed tracing — see exactly why a request landed on a model"
        badge={{ text: "LIVE", tone: "red" }}
        actions={
          <Badge
            variant="outline"
            className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[10px] text-white/70"
          >
            REQ #{selected.id.replace("t", "")}
          </Badge>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* left rail: request selector */}
        <RequestSelector
          traffic={traffic}
          selectedId={selected.id}
          onSelect={setSelectedId}
        />

        {/* right: trace detail */}
        <div className="space-y-3">
          {/* request summary */}
          <div className="noc-panel p-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Request</span>
                <span className="font-mono font-bold text-white">#{selected.id.replace("t", "")}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Client</span>
                <span className="font-medium text-white">{selected.client}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Task</span>
                <span className="font-medium text-white">{selected.task}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Model</span>
                <span className="font-medium text-[var(--noc-cyan)]">{selected.model}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Latency</span>
                <span className="font-mono font-bold text-white">{selected.latency}ms</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Tokens</span>
                <span className="font-mono font-bold text-white">{selected.tokens.toLocaleString("en-US")}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Cost</span>
                <span className="font-mono font-bold text-[var(--noc-amber)]">${selected.cost.toFixed(3)}</span>
              </div>
              <div className="ml-auto">
                <StatusPill status={selected.status} />
              </div>
            </div>
            {selected.note && (
              <div className="mt-2 flex items-center gap-1.5 border-t border-[var(--noc-border)] pt-2 text-[10px] italic text-[var(--noc-amber)]">
                <CornerDownRight className="h-3 w-3" />
                {selected.note}
              </div>
            )}
          </div>

          {/* failure cascade (only for fallback/error) */}
          {trace.cascade && <CascadeFlow cascade={trace.cascade} />}

          {/* timeline + waterfall */}
          <div className="grid gap-3 xl:grid-cols-2">
            <TraceTimeline phases={trace.phases} totalMs={trace.totalMs} />
            <SpanWaterfall phases={trace.phases} totalMs={trace.totalMs} />
          </div>
        </div>
      </div>
    </div>
  );
}

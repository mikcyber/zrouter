"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MonitorSmartphone,
  Activity,
  DollarSign,
  Zap,
  Cpu,
  Clock,
  ArrowRight,
  Loader2,
  Radio,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { useNoc } from "@/lib/noc/store";
import { useToast } from "@/hooks/use-toast";

/* ---------- types ---------- */
interface ClientRow {
  name: string;
  requests: number;
  tokens: number;
  cost: number;
  avgLatency: number;
  successRate: number;
  lastActive: string | null;
  topModel: string;
  status: "connected" | "idle";
}

interface ClientsResponse {
  clients: ClientRow[];
}

/* ---------- helpers ---------- */
function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return `${n}`;
}

function fmtCost(c: number): string {
  return `$${c.toFixed(2)}`;
}

function fmtRelative(iso: string | null): string {
  if (!iso) return "never";
  try {
    const d = new Date(iso).getTime();
    const diff = Date.now() - d;
    if (diff < 5_000) return "now";
    if (diff < 60_000) return `${Math.floor(diff / 1000)}s ago`;
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
    return `${Math.floor(diff / 86_400_000)}d ago`;
  } catch {
    return "never";
  }
}

/* ---------- stat card ---------- */
function StatCard({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  tone?: string;
  icon: typeof MonitorSmartphone;
}) {
  return (
    <div className="noc-panel flex items-center justify-between gap-3 rounded-lg p-3.5">
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
          {label}
        </div>
        <div
          className="mt-1 font-mono text-[22px] font-bold leading-none"
          style={{ color: tone ?? "rgba(255,255,255,0.92)" }}
        >
          {value}
        </div>
      </div>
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
    </div>
  );
}

/* ---------- single client metric ---------- */
function ClientMetric({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  tone?: string;
  icon: typeof Activity;
}) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="h-3 w-3 text-[var(--muted-foreground)]" />
      <div className="min-w-0">
        <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]/70">
          {label}
        </div>
        <div
          className="font-mono text-[11px] font-semibold leading-tight"
          style={{ color: tone ?? "rgba(255,255,255,0.85)" }}
        >
          {value}
        </div>
      </div>
    </div>
  );
}

/* ---------- client card ---------- */
function ClientCard({ client }: { client: ClientRow }) {
  const setView = useNoc((s) => s.setView);
  const connected = client.status === "connected";
  const color = connected ? "var(--noc-green)" : "var(--muted-foreground)";

  return (
    <div className="noc-panel-2 group flex flex-col rounded-lg p-4 transition-colors hover:border-[var(--noc-cyan)]/30">
      {/* ----- header ----- */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${connected ? "noc-pulse" : ""}`}
            style={{ backgroundColor: color, color }}
          />
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-white">{client.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span
                className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
                style={{
                  color,
                  backgroundColor: `color-mix(in oklch, ${color} 12%, transparent)`,
                }}
              >
                {connected ? "CONNECTED" : "IDLE"}
              </span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 font-mono text-[10px] text-[var(--muted-foreground)]">
          <Clock className="h-2.5 w-2.5" />
          {fmtRelative(client.lastActive)}
        </div>
      </div>

      {/* ----- stats grid ----- */}
      <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-[var(--noc-border-soft)] pt-3">
        <ClientMetric
          label="Requests"
          value={client.requests.toLocaleString("en-US")}
          icon={Activity}
        />
        <ClientMetric
          label="Tokens"
          value={fmtCompact(client.tokens)}
          icon={Cpu}
          tone="var(--noc-violet)"
        />
        <ClientMetric
          label="Cost"
          value={fmtCost(client.cost)}
          icon={DollarSign}
          tone="var(--noc-amber)"
        />
        <ClientMetric
          label="Avg latency"
          value={`${client.avgLatency}ms`}
          icon={Zap}
          tone={client.avgLatency > 1500 ? "var(--noc-amber)" : undefined}
        />
      </div>

      {/* ----- bottom row: top model + success rate ----- */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--noc-border-soft)] pt-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Top model</span>
          <span className="truncate rounded border border-[var(--noc-border)] bg-[var(--noc-panel)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--noc-cyan)]">
            {client.topModel || "—"}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Success</span>
          <span
            className="font-mono text-[11px] font-bold"
            style={{
              color:
                client.successRate >= 99
                  ? "var(--noc-green)"
                  : client.successRate >= 95
                    ? "var(--noc-amber)"
                    : "var(--noc-red)",
            }}
          >
            {client.successRate.toFixed(1)}%
          </span>
        </div>
      </div>

      {/* ----- footer button ----- */}
      <div className="mt-3 flex items-center justify-end">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setView("live-traffic")}
          className="h-7 gap-1.5 border-[var(--noc-border)] bg-transparent px-2.5 text-[10px] font-semibold text-white/80 hover:border-[var(--noc-cyan)]/40 hover:bg-transparent hover:text-[var(--noc-cyan)]"
        >
          View Traffic
          <ArrowRight className="h-3 w-3 opacity-60 transition-transform group-hover:translate-x-0.5" />
        </Button>
      </div>
    </div>
  );
}

/* =================================================================
   Main view
   ================================================================= */
export function ClientsView() {
  const { toast } = useToast();
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const inFlight = useRef(false);

  const fetchClients = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch("/api/gateway/clients", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load clients");
      const data = (await res.json()) as ClientsResponse;
      setClients(data.clients ?? []);
    } catch {
      // silent on poll
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      fetchClients().catch(() => {
        toast({
          variant: "destructive",
          title: "Failed to load",
          description: "Could not fetch connected clients.",
        });
      });
    }, 0);
    const t = window.setInterval(fetchClients, 5000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(t);
    };
  }, [fetchClients, toast]);

  const total = clients.length;
  const connectedCount = clients.filter((c) => c.status === "connected").length;
  const totalRequests = clients.reduce((acc, c) => acc + c.requests, 0);
  const totalCost = clients.reduce((acc, c) => acc + c.cost, 0);

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={MonitorSmartphone}
        title="Clients"
        subtitle="Connected AI coding clients and their traffic"
        badge={{
          text: connectedCount > 0 ? `${connectedCount} LIVE` : `${total} TOTAL`,
          tone: connectedCount > 0 ? "green" : "cyan",
        }}
      />

      {/* ===== stats row ===== */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total Clients" value={total} icon={MonitorSmartphone} tone="var(--noc-cyan)" />
        <StatCard
          label="Connected"
          value={connectedCount}
          icon={Radio}
          tone={connectedCount > 0 ? "var(--noc-green)" : "var(--muted-foreground)"}
        />
        <StatCard
          label="Total Requests"
          value={totalRequests.toLocaleString("en-US")}
          icon={Activity}
          tone="var(--noc-violet)"
        />
        <StatCard
          label="Total Cost"
          value={fmtCost(totalCost)}
          icon={DollarSign}
          tone="var(--noc-amber)"
        />
      </div>

      {/* ===== client grid ===== */}
      {loading ? (
        <div className="noc-panel flex items-center justify-center gap-2 py-10 text-[12px] text-[var(--muted-foreground)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading clients…
        </div>
      ) : clients.length === 0 ? (
        <div className="noc-panel flex flex-col items-center justify-center gap-3 py-12 text-center">
          <MonitorSmartphone className="h-8 w-8 text-[var(--muted-foreground)]/40" />
          <div>
            <div className="text-[13px] font-semibold text-white/80">No clients yet</div>
            <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
              Send a request through the gateway to see your first client here.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {clients.map((c) => (
            <ClientCard key={c.name} client={c} />
          ))}
        </div>
      )}
    </div>
  );
}

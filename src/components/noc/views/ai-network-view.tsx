"use client";

import { useMemo } from "react";
import {
  Share2,
  Users,
  Cpu,
  ArrowRight,
  Activity,
  ChevronRight,
} from "lucide-react";
import { useNoc } from "@/lib/noc/store";
import { healthColor, healthLabel } from "@/lib/noc/mock-data";
import type { ClientNode, ModelNode } from "@/lib/noc/mock-data";
import { CLIENT_ICONS } from "@/lib/noc/icons";
import { RoutingMap } from "@/components/noc/routing-map";
import { ViewHeader } from "./view-header";
import { AnimatedNumber } from "@/components/noc/animated-number";

function fmtTokens(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return `${n}`;
}

function fmtCost(n: number) {
  if (n <= 0) return "$0";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

function ClientRow({ c, onOpen }: { c: ClientNode; onOpen: () => void }) {
  const Icon = CLIENT_ICONS[c.icon] ?? CLIENT_ICONS.bot;
  const connected = c.status === "connected";
  return (
    <button
      onClick={onOpen}
      className="noc-panel-2 group flex w-full items-center gap-2.5 rounded-md p-2.5 text-left transition-all hover:border-[var(--noc-cyan)]/30 hover:bg-white/[0.02]"
    >
      <span
        className="grid h-8 w-8 shrink-0 place-items-center rounded-md"
        style={{
          backgroundColor: connected
            ? "color-mix(in oklch, var(--noc-cyan) 14%, transparent)"
            : "rgba(255,255,255,0.04)",
          color: connected ? "var(--noc-cyan)" : "var(--muted-foreground)",
        }}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {connected ? (
            <span className="noc-pulse h-1.5 w-1.5 rounded-full bg-[var(--noc-green)] text-[var(--noc-green)]" />
          ) : (
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--muted-foreground)]/40" />
          )}
          <span className="truncate text-[12px] font-semibold text-white">{c.name}</span>
          <span
            className="ml-auto text-[9px] font-bold uppercase tracking-wide"
            style={{ color: connected ? "var(--noc-green)" : "var(--muted-foreground)" }}
          >
            {connected ? "ONLINE" : "IDLE"}
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between font-mono text-[10px]">
          <span className="text-[var(--muted-foreground)]">
            <span className="text-white/80">{c.requests.toLocaleString("en-US")}</span> req ·{" "}
            <span className="text-[var(--noc-cyan)]/90">{fmtTokens(c.tokens)}</span> tok
          </span>
          <span className="text-[var(--noc-amber)]/90">{fmtCost(c.cost)}</span>
        </div>
      </div>
      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--muted-foreground)] opacity-0 transition-opacity group-hover:opacity-100" />
    </button>
  );
}

function ModelRow({ m, selected, onSelect }: { m: ModelNode; selected: boolean; onSelect: () => void }) {
  const color = healthColor(m.health);
  return (
    <button
      onClick={onSelect}
      className={`noc-panel-2 group w-full rounded-md p-2.5 text-left transition-all hover:border-[var(--noc-cyan)]/30 hover:bg-white/[0.02] ${
        selected ? "border-[var(--noc-cyan)] glow-cyan" : ""
      }`}
    >
      <div className="flex items-center gap-1.5">
        <span className="noc-pulse h-2 w-2 rounded-full" style={{ backgroundColor: color, color }} />
        <span className="truncate text-[12px] font-semibold text-white">{m.name}</span>
        <span className="ml-auto font-mono text-[10px] font-bold" style={{ color }}>
          {m.latency}ms
        </span>
      </div>
      <div className="mt-0.5 flex items-center justify-between">
        <span className="truncate text-[10px] text-[var(--muted-foreground)]">{m.provider}</span>
        <span className="text-[9px] font-bold uppercase tracking-wide" style={{ color }}>
          {healthLabel(m.health)}
        </span>
      </div>
      {/* quota bar */}
      <div className="mt-2">
        <div className="flex items-center justify-between text-[9px] text-[var(--muted-foreground)]">
          <span>QUOTA</span>
          <span className="font-mono">{m.quota}%</span>
        </div>
        <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-white/5">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${m.quota}%`,
              backgroundColor: m.quota > 60 ? "var(--noc-green)" : m.quota > 30 ? "var(--noc-amber)" : "var(--noc-red)",
            }}
          />
        </div>
      </div>
    </button>
  );
}

export function AINetworkView() {
  const setView = useNoc((s) => s.setView);
  const setSelectedModel = useNoc((s) => s.setSelectedModel);
  const selectedModelId = useNoc((s) => s.selectedModelId);
  const rpm = useNoc((s) => s.rpm);
  const clients = useNoc((s) => s.clients);
  const models = useNoc((s) => s.models);

  const activeModels = useMemo(() => models.filter((m) => m.active), [models]);
  const connectedClients = useMemo(() => clients.filter((c) => c.status === "connected").length, [clients]);
  const totalRequests = useMemo(() => clients.reduce((s, c) => s + c.requests, 0), [clients]);
  const totalTokens = useMemo(() => clients.reduce((s, c) => s + c.tokens, 0), [clients]);
  const totalCost = useMemo(() => clients.reduce((s, c) => s + c.cost, 0), [clients]);

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Share2}
        title="AI Network"
        subtitle="Live topology of clients, router, and models"
        badge={{ text: "LIVE", tone: "red" }}
        actions={
          <div className="hidden items-center gap-4 sm:flex">
            <div className="flex flex-col items-end">
              <span className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">clients</span>
              <span className="font-mono text-[14px] font-bold text-white">
                {connectedClients}/{clients.length}
              </span>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">models</span>
              <span className="font-mono text-[14px] font-bold text-[var(--noc-cyan)]">{activeModels.length}</span>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">router</span>
              <span className="flex items-center gap-1 font-mono text-[14px] font-bold text-[var(--noc-green)]">
                <Activity className="h-3 w-3" />
                {rpm}
                <span className="text-[10px] font-normal text-[var(--muted-foreground)]">rpm</span>
              </span>
            </div>
          </div>
        }
      />

      <div className="grid gap-3 xl:grid-cols-[1fr_320px]">
        {/* ---------------- left: routing map hero ---------------- */}
        <div className="min-w-0">
          <RoutingMap />
          {/* footer summary strip below map */}
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="noc-panel p-3">
              <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Total requests</div>
              <div className="mt-0.5 font-mono text-[15px] font-bold text-white">
                <AnimatedNumber value={totalRequests} format="compact" decimals={1} />
              </div>
            </div>
            <div className="noc-panel p-3">
              <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Tokens routed</div>
              <div className="mt-0.5 font-mono text-[15px] font-bold text-[var(--noc-violet)]">
                <AnimatedNumber value={totalTokens} format="compact" decimals={1} />
              </div>
            </div>
            <div className="noc-panel p-3">
              <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Total cost</div>
              <div className="mt-0.5 font-mono text-[15px] font-bold text-[var(--noc-amber)]">
                <AnimatedNumber value={totalCost} format="currency" decimals={2} />
              </div>
            </div>
            <div className="noc-panel p-3">
              <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Active models</div>
              <div className="mt-0.5 font-mono text-[15px] font-bold text-[var(--noc-cyan)]">
                {activeModels.length}
                <span className="ml-1 text-[10px] font-normal text-[var(--muted-foreground)]">/ {models.length}</span>
              </div>
            </div>
          </div>
        </div>

        {/* ---------------- right rail ---------------- */}
        <div className="grid gap-3">
          {/* Connected Clients panel */}
          <div className="noc-panel flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--noc-cyan)]" />
                <span className="text-[12px] font-bold tracking-wide text-white">CONNECTED CLIENTS</span>
              </div>
              <button
                onClick={() => setView("clients")}
                className="flex items-center gap-1 text-[10px] text-[var(--muted-foreground)] transition-colors hover:text-[var(--noc-cyan)]"
              >
                manage <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <div className="noc-scroll max-h-[340px] flex-1 overflow-y-auto p-2.5">
              <div className="space-y-1.5">
                {clients.map((c) => (
                  <ClientRow key={c.id} c={c} onOpen={() => setView("clients")} />
                ))}
              </div>
            </div>
          </div>

          {/* Active Models panel */}
          <div className="noc-panel flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[var(--noc-violet)]" />
                <span className="text-[12px] font-bold tracking-wide text-white">ACTIVE MODELS</span>
              </div>
              <button
                onClick={() => setView("models")}
                className="flex items-center gap-1 text-[10px] text-[var(--muted-foreground)] transition-colors hover:text-[var(--noc-cyan)]"
              >
                inspect <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <div className="noc-scroll max-h-[420px] flex-1 overflow-y-auto p-2.5">
              <div className="space-y-1.5">
                {activeModels.map((m) => (
                  <ModelRow
                    key={m.id}
                    m={m}
                    selected={selectedModelId === m.id}
                    onSelect={() => setSelectedModel(m.id)}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

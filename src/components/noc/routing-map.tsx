"use client";

import { useCallback, useMemo } from "react";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Handle,
  Position,
  type Node,
  type Edge,
  type NodeProps,
  BackgroundProps,
} from "@xyflow/react";
import { healthColor, healthLabel } from "@/lib/noc/mock-data";
import { CLIENT_ICONS } from "@/lib/noc/icons";
import { useNoc } from "@/lib/noc/store";
import { Workflow, ArrowRight, Activity } from "lucide-react";

/* ---------------- Client node ---------------- */
function ClientNode({ data }: NodeProps) {
  const Icon = CLIENT_ICONS[data.icon as string] ?? CLIENT_ICONS.bot;
  const connected = data.status === "connected";
  return (
    <div
      className={`relative flex items-center gap-2.5 rounded-lg border bg-[var(--noc-panel-2)] px-3 py-2.5 ${
        connected ? "border-[var(--noc-cyan)]/40" : "border-[var(--noc-border)] opacity-60"
      }`}
      style={{ width: 180 }}
    >
      <Handle type="source" position={Position.Right} style={{ background: "var(--noc-cyan)" }} />
      <span
        className="grid h-8 w-8 shrink-0 place-items-center rounded-md"
        style={{
          backgroundColor: connected ? "color-mix(in oklch, var(--noc-cyan) 14%, transparent)" : "rgba(255,255,255,0.04)",
          color: connected ? "var(--noc-cyan)" : "var(--muted-foreground)",
        }}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[12px] font-semibold text-white">{data.label as string}</span>
          {connected && (
            <span className="noc-pulse h-1.5 w-1.5 rounded-full bg-[var(--noc-green)] text-[var(--noc-green)]" />
          )}
        </div>
        <div className="font-mono text-[10px] text-[var(--muted-foreground)]">
          {data.requests as number} req · {(data.tokens as number) / 1_000_000 >= 1
            ? `${((data.tokens as number) / 1_000_000).toFixed(1)}M`
            : `${Math.round((data.tokens as number) / 1000)}K`}{" "}
          tok
        </div>
      </div>
    </div>
  );
}

/* ---------------- Router hub node ---------------- */
function RouterNode({ data }: NodeProps) {
  return (
    <div className="relative">
      <Handle type="target" position={Position.Left} style={{ background: "var(--noc-cyan)" }} />
      <div
        className="relative grid place-items-center rounded-2xl border-2 border-[var(--noc-cyan)] bg-[var(--noc-panel)] px-6 py-5 glow-cyan"
        style={{ width: 168 }}
      >
        <div className="absolute inset-0 rounded-2xl bg-[var(--noc-cyan)]/[0.06]" />
        <div className="relative flex flex-col items-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl border border-[var(--noc-cyan)]/50 bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)]">
            <Workflow className="h-6 w-6" strokeWidth={2.2} />
          </span>
          <span className="mt-2 text-[13px] font-bold tracking-wide text-white">AI ROUTER</span>
          <span className="text-[9px] uppercase tracking-[0.16em] text-[var(--noc-cyan)]">Semantic · Live</span>
          <div className="mt-2 flex items-center gap-1 rounded-full bg-white/5 px-2 py-0.5">
            <Activity className="h-2.5 w-2.5 text-[var(--noc-green)]" />
            <span className="font-mono text-[10px] text-[var(--noc-green)]">{data.rpm as number} rpm</span>
          </div>
        </div>
        {/* outgoing handles fanned to the right */}
        <Handle type="source" position={Position.Right} id="out" style={{ background: "var(--noc-cyan)" }} />
      </div>
    </div>
  );
}

/* ---------------- Model node ---------------- */
function ModelNode({ data, selected }: NodeProps) {
  const health = data.health as string;
  const color = healthColor(health as never);
  const isActive = data.active as boolean;
  const isSelected = selected;
  return (
    <div
      className={`relative rounded-lg border bg-[var(--noc-panel-2)] px-3 py-2.5 transition-all ${
        isSelected ? "border-[var(--noc-cyan)] glow-cyan" : isActive ? "border-[var(--noc-border)]" : "border-[var(--noc-border)] opacity-50"
      }`}
      style={{ width: 196 }}
    >
      <Handle type="target" position={Position.Left} style={{ background: color }} />
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span
            className="noc-pulse h-2 w-2 rounded-full"
            style={{ backgroundColor: color, color }}
          />
          <span className="text-[12px] font-semibold text-white">{data.label as string}</span>
        </div>
        <span className="font-mono text-[10px] font-bold" style={{ color }}>
          {data.latency as number}ms
        </span>
      </div>
      <div className="mt-0.5 flex items-center justify-between">
        <span className="text-[10px] text-[var(--muted-foreground)]">{data.provider as string}</span>
        <span className="text-[9px] font-bold uppercase tracking-wide" style={{ color }}>
          {healthLabel(health as never)}
        </span>
      </div>
      {/* quota bar */}
      <div className="mt-2">
        <div className="flex items-center justify-between text-[9px] text-[var(--muted-foreground)]">
          <span>QUOTA</span>
          <span className="font-mono">{data.quota as number}%</span>
        </div>
        <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-white/5">
          <div
            className="h-full rounded-full"
            style={{
              width: `${data.quota as number}%`,
              backgroundColor: color,
            }}
          />
        </div>
      </div>
    </div>
  );
}

const nodeTypes = {
  client: ClientNode,
  router: RouterNode,
  model: ModelNode,
};

export function RoutingMap() {
  const { rpm, selectedModelId, setSelectedModel, fluctuateProviders, clients, models } = useNoc();

  const nodes: Node[] = useMemo(() => {
    const clientNodes: Node[] = clients.map((c, i) => ({
      id: `c-${c.id}`,
      type: "client",
      position: { x: 0, y: i * 86 },
      data: { ...c, label: c.name },
      draggable: false,
    }));
    const routerNode: Node = {
      id: "router",
      type: "router",
      position: { x: 250, y: 150 },
      data: { rpm },
      draggable: false,
    };
    const modelNodes: Node[] = models.map((m, i) => ({
      id: `m-${m.id}`,
      type: "model",
      position: { x: 520, y: i * 78 },
      data: { ...m, label: m.name },
      draggable: false,
      selected: selectedModelId === m.id,
    }));
    return [...clientNodes, routerNode, ...modelNodes];
  }, [clients, models, rpm, selectedModelId]);

  const edges: Edge[] = useMemo(() => {
    const clientEdges: Edge[] = clients.filter((c) => c.status === "connected").map((c) => ({
      id: `e-c-${c.id}`,
      source: `c-${c.id}`,
      target: "router",
      animated: true,
      type: "smoothstep",
      style: { stroke: "var(--noc-cyan)", strokeWidth: 1.6 },
    }));
    const modelEdges: Edge[] = models.filter((m) => m.active).map((m) => ({
      id: `e-m-${m.id}`,
      source: "router",
      sourceHandle: "out",
      target: `m-${m.id}`,
      animated: selectedModelId === m.id,
      type: "smoothstep",
      style: {
        stroke: selectedModelId === m.id ? "var(--noc-cyan)" : "#2a3a4d",
        strokeWidth: selectedModelId === m.id ? 2.2 : 1.3,
      },
    }));
    return [...clientEdges, ...modelEdges];
  }, [clients, models, selectedModelId]);

  const onNodeClick = useCallback(
    (_: unknown, node: Node) => {
      if (node.id.startsWith("m-")) {
        setSelectedModel(node.id.replace("m-", ""));
      }
    },
    [setSelectedModel]
  );

  // touch the store occasionally to re-render latency via fluctuate
  const minimapColor = (n: Node) => {
    if (n.id === "router") return "var(--noc-cyan)";
    if (n.id.startsWith("m-")) {
      const m = models.find((x) => `m-${x.id}` === n.id);
      return m ? healthColor(m.health) : "#555";
    }
    return "#3a4a5d";
  };

  return (
    <div className="noc-panel noc-grid-bg relative h-[500px] overflow-hidden">
      {/* header */}
      <div className="absolute left-0 right-0 top-0 z-10 flex items-center justify-between border-b border-[var(--noc-border)] bg-[var(--noc-panel)]/80 px-4 py-2.5 backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <Workflow className="h-4 w-4 text-[var(--noc-cyan)]" />
          <span className="text-[12px] font-bold tracking-wide text-white">LIVE AI ROUTING MAP</span>
          <span className="ml-1 flex items-center gap-1 rounded-full bg-[var(--noc-red)]/15 px-2 py-0.5">
            <span className="noc-pulse h-1.5 w-1.5 rounded-full bg-[var(--noc-red)] text-[var(--noc-red)]" />
            <span className="text-[9px] font-bold text-[var(--noc-red)]">LIVE</span>
          </span>
        </div>
        <div className="hidden items-center gap-3 text-[10px] text-[var(--muted-foreground)] sm:flex">
          <span className="flex items-center gap-1">
            <ArrowRight className="h-3 w-3 text-[var(--noc-cyan)]" /> click a model to inspect
          </span>
          <button
            onClick={fluctuateProviders}
            className="rounded border border-[var(--noc-border)] px-2 py-0.5 hover:border-[var(--noc-cyan)]/40 hover:text-white"
          >
            ↻ refresh
          </button>
        </div>
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={onNodeClick}
        fitView
        fitViewOptions={{ padding: 0.2, minZoom: 0.65, maxZoom: 1.0 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        panOnDrag
        zoomOnScroll={false}
        panOnScroll
        minZoom={0.5}
        maxZoom={1.6}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#1b2735" />
        <MiniMap
          pannable
          zoomable
          nodeColor={minimapColor}
          maskColor="rgba(8,11,16,0.7)"
          className="!bottom-3 !right-3"
          style={{ width: 140, height: 70 }}
        />
        <Controls showInteractive={false} className="!bottom-3 !left-3" />
      </ReactFlow>

      {/* legend */}
      <div className="pointer-events-none absolute right-3 top-12 z-10 flex flex-col items-end gap-1 rounded-lg border border-[var(--noc-border)] bg-[var(--noc-panel)]/85 px-2.5 py-1.5 backdrop-blur-sm">
        <span className="flex items-center gap-1 text-[10px] text-[var(--muted-foreground)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-green)]" /> healthy
        </span>
        <span className="flex items-center gap-1 text-[10px] text-[var(--muted-foreground)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-amber)]" /> degraded
        </span>
        <span className="flex items-center gap-1 text-[10px] text-[var(--muted-foreground)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-cyan)]" /> local
        </span>
        <span className="flex items-center gap-1 text-[10px] text-[var(--muted-foreground)]">
          <span className="h-2 w-3 rounded-full bg-[var(--noc-cyan)] shadow-[0_0_6px_var(--noc-cyan)]" /> active route
        </span>
      </div>
    </div>
  );
}

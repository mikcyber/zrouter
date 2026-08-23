"use client";

import { useCallback, useState } from "react";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Handle,
  Position,
  useNodesState,
  useEdgesState,
  addEdge,
  type Node,
  type Edge,
  type NodeProps,
  type Connection,
} from "@xyflow/react";
import {
  Workflow,
  Save,
  RotateCcw,
  Plus,
  Pencil,
  ArrowRight,
  ListChecks,
  MousePointer2,
  Cpu,
  GitBranch,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { CLIENT_ICONS } from "@/lib/noc/icons";
import { healthColor, healthLabel, type HealthState } from "@/lib/noc/mock-data";
import { toast } from "@/hooks/use-toast";

/* =================================================================
   Custom node components
   ================================================================= */

/* ---------- Source node (client input) ---------- */
function SourceNode({ data }: NodeProps) {
  const iconName = (data.icon as string) ?? "bot";
  const Icon = CLIENT_ICONS[iconName] ?? CLIENT_ICONS.bot;
  return (
    <div
      className="relative flex items-center gap-2.5 rounded-lg border bg-[var(--noc-panel-2)] px-3 py-2.5"
      style={{
        width: 188,
        borderColor: "color-mix(in oklch, var(--noc-cyan) 45%, transparent)",
      }}
    >
      <Handle type="source" position={Position.Right} style={{ background: "var(--noc-cyan)" }} />
      <span
        className="grid h-8 w-8 shrink-0 place-items-center rounded-md"
        style={{
          backgroundColor: "color-mix(in oklch, var(--noc-cyan) 14%, transparent)",
          color: "var(--noc-cyan)",
        }}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[9px] font-bold uppercase tracking-wide text-[var(--noc-cyan)]/80">Source</div>
        <div className="truncate text-[12px] font-semibold text-white">{data.label as string}</div>
      </div>
    </div>
  );
}

/* ---------- Task classifier node ---------- */
function TaskNode({ data }: NodeProps) {
  return (
    <div className="relative">
      <Handle type="target" position={Position.Left} style={{ background: "var(--noc-violet)" }} />
      <div
        className="rounded-lg border-2 bg-[var(--noc-panel)] px-4 py-3"
        style={{
          width: 208,
          borderColor: "var(--noc-violet)",
        }}
      >
        <div className="flex items-center gap-2">
          <span
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[var(--noc-violet)]"
            style={{ backgroundColor: "color-mix(in oklch, var(--noc-violet) 16%, transparent)" }}
          >
            <Workflow className="h-3.5 w-3.5" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <div className="text-[9px] font-bold uppercase tracking-wide text-[var(--noc-violet)]/80">Task</div>
            <div className="truncate text-[12px] font-bold text-white">{data.label as string}</div>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-violet)]" />
          <span>classifies intent · 8 task types</span>
        </div>
      </div>
      <Handle type="source" position={Position.Right} id="out" style={{ background: "var(--noc-violet)" }} />
    </div>
  );
}

/* ---------- Condition (decision) node ---------- */
function ConditionNode({ data }: NodeProps) {
  const branches = (data.branches as string[] | undefined) ?? ["yes", "no"];
  return (
    <div className="relative">
      <Handle type="target" position={Position.Left} style={{ background: "var(--noc-amber)" }} />
      <div
        className="rounded-lg border-2 bg-[var(--noc-panel-2)] px-3 py-2.5"
        style={{
          width: 224,
          borderColor: "var(--noc-amber)",
          boxShadow: "0 0 14px -5px color-mix(in oklch, var(--noc-amber) 55%, transparent)",
        }}
      >
        <div className="flex items-center gap-1.5">
          <GitBranch className="h-3 w-3 text-[var(--noc-amber)]" />
          <span className="text-[9px] font-bold uppercase tracking-wide text-[var(--noc-amber)]">Condition</span>
        </div>
        <div className="mt-1 font-mono text-[11px] leading-snug text-white">{data.label as string}</div>
        <div className="mt-2 flex flex-col gap-1">
          {branches.map((b) => (
            <div key={b} className="flex items-center justify-end gap-1.5 pr-1">
              <span className="text-[9px] uppercase text-[var(--muted-foreground)]">{b}</span>
              <span className="h-1 w-1 rounded-full bg-[var(--noc-amber)]" />
            </div>
          ))}
        </div>
      </div>
      {/* fanned source handles — one per branch */}
      {branches.map((b, i) => (
        <Handle
          key={b}
          type="source"
          position={Position.Right}
          id={b}
          style={{
            background: "var(--noc-amber)",
            top: 38 + i * 16,
          }}
        />
      ))}
    </div>
  );
}

/* ---------- Model output node ---------- */
function ModelNode({ data }: NodeProps) {
  const health = (data.health as HealthState) ?? "healthy";
  const color = healthColor(health);
  return (
    <div
      className="relative rounded-lg border bg-[var(--noc-panel-2)] px-3 py-2.5"
      style={{
        width: 208,
        borderColor: `color-mix(in oklch, ${color} 45%, transparent)`,
      }}
    >
      <Handle type="target" position={Position.Left} style={{ background: color }} />
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className="noc-pulse h-2 w-2 rounded-full" style={{ backgroundColor: color, color }} />
          <span className="truncate text-[12px] font-semibold text-white">{data.label as string}</span>
        </div>
        <span className="font-mono text-[10px] font-bold" style={{ color }}>
          {data.latency as number}ms
        </span>
      </div>
      <div className="mt-0.5 flex items-center justify-between">
        <span className="truncate text-[10px] text-[var(--muted-foreground)]">{data.provider as string}</span>
        <span className="text-[9px] font-bold uppercase tracking-wide" style={{ color }}>
          {healthLabel(health)}
        </span>
      </div>
    </div>
  );
}

const nodeTypes = {
  source: SourceNode,
  task: TaskNode,
  condition: ConditionNode,
  model: ModelNode,
};

/* =================================================================
   Initial sample flow
   ================================================================= */

const initialNodes: Node[] = [
  { id: "s-cursor", type: "source", position: { x: 0, y: 0 }, data: { label: "Cursor", icon: "cursor" } },
  { id: "s-claude", type: "source", position: { x: 0, y: 110 }, data: { label: "Claude Code", icon: "terminal" } },
  { id: "t-classifier", type: "task", position: { x: 290, y: 80 }, data: { label: "Task Classifier" } },
  {
    id: "c-coding",
    type: "condition",
    position: { x: 600, y: -20 },
    data: { label: "IF task == coding", branches: ["yes", "no"] },
  },
  {
    id: "c-arch",
    type: "condition",
    position: { x: 600, y: 170 },
    data: { label: "IF task == architecture", branches: ["yes", "no"] },
  },
  {
    id: "c-context",
    type: "condition",
    position: { x: 600, y: 360 },
    data: { label: "IF context > 100K", branches: ["yes", "no"] },
  },
  {
    id: "m-opus",
    type: "model",
    position: { x: 940, y: 0 },
    data: { label: "Claude Opus", provider: "Anthropic", latency: 34, health: "healthy" as HealthState },
  },
  {
    id: "m-gemini",
    type: "model",
    position: { x: 940, y: 220 },
    data: { label: "Gemini Pro", provider: "Google", latency: 41, health: "healthy" as HealthState },
  },
  {
    id: "m-deepseek",
    type: "model",
    position: { x: 940, y: 420 },
    data: { label: "DeepSeek V3", provider: "DeepSeek", latency: 88, health: "healthy" as HealthState },
  },
];

const initialEdges: Edge[] = [
  { id: "e1", source: "s-cursor", target: "t-classifier", type: "smoothstep", animated: true, style: { stroke: "var(--noc-cyan)", strokeWidth: 1.6 } },
  { id: "e2", source: "s-claude", target: "t-classifier", type: "smoothstep", animated: true, style: { stroke: "var(--noc-cyan)", strokeWidth: 1.6 } },
  { id: "e3", source: "t-classifier", sourceHandle: "out", target: "c-coding", type: "smoothstep", style: { stroke: "var(--noc-violet)", strokeWidth: 1.4 } },
  { id: "e4", source: "t-classifier", sourceHandle: "out", target: "c-arch", type: "smoothstep", style: { stroke: "var(--noc-violet)", strokeWidth: 1.4 } },
  { id: "e5", source: "t-classifier", sourceHandle: "out", target: "c-context", type: "smoothstep", style: { stroke: "var(--noc-violet)", strokeWidth: 1.4 } },
  { id: "e6", source: "c-coding", sourceHandle: "yes", target: "m-opus", type: "smoothstep", animated: true, style: { stroke: "var(--noc-amber)", strokeWidth: 1.6 } },
  { id: "e7", source: "c-arch", sourceHandle: "yes", target: "m-opus", type: "smoothstep", animated: true, style: { stroke: "var(--noc-amber)", strokeWidth: 1.6 } },
  { id: "e8", source: "c-context", sourceHandle: "yes", target: "m-gemini", type: "smoothstep", animated: true, style: { stroke: "var(--noc-amber)", strokeWidth: 1.6 } },
];

/* =================================================================
   Routing rules panel data
   ================================================================= */

const ROUTING_RULES: { id: string; expr: string; target: string; targetTone: "cyan" | "green" | "violet" }[] = [
  { id: "r1", expr: "task == coding", target: "Claude Opus", targetTone: "green" },
  { id: "r2", expr: "task == architecture", target: "Claude Opus", targetTone: "green" },
  { id: "r3", expr: "context > 100K", target: "Gemini Pro", targetTone: "cyan" },
  { id: "r4", expr: "cost > $0.30", target: "DeepSeek", targetTone: "cyan" },
  { id: "r5", expr: "privacy == true", target: "Ollama Local", targetTone: "violet" },
];

const targetToneCls: Record<string, string> = {
  cyan: "bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]",
  green: "bg-[var(--noc-green)]/10 text-[var(--noc-green)]",
  violet: "bg-[var(--noc-violet)]/12 text-[var(--noc-violet)]",
};

/* =================================================================
   Palette definitions
   ================================================================= */

type NodeTypeKey = "source" | "task" | "condition" | "model";

const PALETTE: {
  type: NodeTypeKey;
  label: string;
  desc: string;
  color: string;
  icon: typeof MousePointer2;
}[] = [
  { type: "source", label: "Source", desc: "Client input", color: "var(--noc-cyan)", icon: MousePointer2 },
  { type: "task", label: "Task", desc: "Intent classifier", color: "var(--noc-violet)", icon: Workflow },
  { type: "condition", label: "Condition", desc: "Branching rule", color: "var(--noc-amber)", icon: GitBranch },
  { type: "model", label: "Model", desc: "Output target", color: "var(--noc-green)", icon: Cpu },
];

function makeNodeData(type: NodeTypeKey) {
  switch (type) {
    case "source":
      return { label: "New Source", icon: "terminal" };
    case "task":
      return { label: "New Task" };
    case "condition":
      return { label: "IF …", branches: ["yes", "no"] };
    case "model":
      return { label: "New Model", provider: "—", latency: 0, health: "healthy" as HealthState };
  }
}

/* =================================================================
   Main view
   ================================================================= */

export function RouterStudioView() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            type: "smoothstep",
            animated: true,
            style: { stroke: "var(--noc-cyan)", strokeWidth: 1.6 },
          },
          eds,
        ),
      );
    },
    [setEdges],
  );

  const addNode = (type: NodeTypeKey) => {
    const id = `n-${type}-${Date.now()}`;
    const newNode: Node = {
      id,
      type,
      position: {
        x: 200 + Math.random() * 400,
        y: 100 + Math.random() * 280,
      },
      data: makeNodeData(type),
    };
    setNodes((nds) => [...nds, newNode]);
    toast({
      title: "Node added",
      description: `${PALETTE.find((p) => p.type === type)?.label} node placed on canvas`,
    });
  };

  const handleReset = () => {
    setNodes(initialNodes);
    setEdges(initialEdges);
    setSavedAt(null);
    toast({
      title: "Flow reset",
      description: "Restored to the default sample routing graph",
    });
  };

  const handleSave = () => {
    const now = new Date();
    setSavedAt(now.toTimeString().slice(0, 8));
    toast({
      title: "Flow saved locally",
      description: `${nodes.length} nodes · ${edges.length} edges kept in this browser session; the active profile was not changed`,
    });
  };

  const minimapColor = (n: Node): string => {
    switch (n.type) {
      case "source":
        return "var(--noc-cyan)";
      case "task":
        return "var(--noc-violet)";
      case "condition":
        return "var(--noc-amber)";
      case "model":
        return healthColor((n.data.health as HealthState) ?? "healthy");
      default:
        return "#3a4a5d";
    }
  };

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Workflow}
        title="Router Studio"
        subtitle="Visual routing prototype — changes are not persisted to the gateway profile"
        badge={{ text: "LOCAL ONLY", tone: "amber" }}
        actions={
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={handleReset}
              className="h-8 gap-1.5 border-[var(--noc-border)] bg-transparent px-3 text-[11px] font-semibold text-[var(--muted-foreground)] hover:border-[var(--noc-cyan)]/40 hover:bg-transparent hover:text-[var(--noc-cyan)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              className="h-8 gap-1.5 border border-[var(--noc-cyan)]/50 bg-[var(--noc-cyan)] px-3 text-[11px] font-bold text-[var(--noc-bg)] hover:bg-[var(--noc-cyan)]/90"
            >
              <Save className="h-3.5 w-3.5" />
              Save Locally
            </Button>
          </>
        }
      />

      {/* ===== Canvas + palette ===== */}
      <div className="noc-panel overflow-hidden">
        <div className="flex flex-col sm:flex-row">
          {/* Node palette sidebar */}
          <aside className="shrink-0 border-b border-[var(--noc-border)] bg-[var(--noc-panel)] p-3 sm:w-44 sm:border-b-0 sm:border-r">
            <div className="mb-2 flex items-center gap-1.5">
              <Plus className="h-3 w-3 text-[var(--noc-cyan)]" />
              <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted-foreground)]">
                Node Palette
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
              {PALETTE.map((p) => {
                const Icon = p.icon;
                return (
                  <button
                    key={p.type}
                    onClick={() => addNode(p.type)}
                    className="group flex items-center gap-2 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2.5 py-2 text-left transition-all hover:border-[var(--noc-cyan)]/40 hover:bg-[var(--noc-panel-2)]/60"
                    style={{ borderColor: `color-mix(in oklch, ${p.color} 25%, transparent)` }}
                  >
                    <span
                      className="grid h-6 w-6 shrink-0 place-items-center rounded"
                      style={{
                        backgroundColor: `color-mix(in oklch, ${p.color} 14%, transparent)`,
                        color: p.color,
                      }}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-white">{p.label}</div>
                      <div className="truncate text-[9px] text-[var(--muted-foreground)]">{p.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 border-t border-[var(--noc-border)] pt-2">
              <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]/70">Stats</div>
              <div className="mt-1 space-y-1 font-mono text-[10px]">
                <div className="flex justify-between">
                  <span className="text-[var(--muted-foreground)]">nodes</span>
                  <span className="text-white/80">{nodes.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted-foreground)]">edges</span>
                  <span className="text-white/80">{edges.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--muted-foreground)]">saved</span>
                  <span className={savedAt ? "text-[var(--noc-green)]" : "text-[var(--muted-foreground)]/60"}>
                    {savedAt ?? "—"}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 hidden rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)]/50 p-2 sm:block">
              <div className="text-[9px] font-bold uppercase tracking-wide text-[var(--noc-cyan)]/80">Tips</div>
              <ul className="mt-1 space-y-0.5 text-[9.5px] leading-snug text-[var(--muted-foreground)]">
                <li>· drag nodes to reposition</li>
                <li>· drag from a handle to connect</li>
                <li>· conditions branch by yes/no</li>
              </ul>
            </div>
          </aside>

          {/* React Flow canvas */}
          <div className="noc-grid-bg relative h-[620px] min-w-0 flex-1">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              nodesDraggable
              nodesConnectable
              elementsSelectable
              panOnDrag
              zoomOnScroll={false}
              panOnScroll
              minZoom={0.4}
              maxZoom={1.8}
              fitView
              fitViewOptions={{ padding: 0.18, minZoom: 0.55, maxZoom: 1.0 }}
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

            {/* overlay legend */}
            <div className="pointer-events-none absolute right-3 top-3 z-10 flex flex-col items-end gap-1 rounded-lg border border-[var(--noc-border)] bg-[var(--noc-panel)]/85 px-2.5 py-1.5 backdrop-blur-sm">
              <span className="flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-cyan)]" /> source
              </span>
              <span className="flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-violet)]" /> task
              </span>
              <span className="flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-amber)]" /> condition
              </span>
              <span className="flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-green)]" /> model
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ===== Routing rules panel ===== */}
      <div className="noc-panel p-4">
        <div className="mb-3 flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-md border border-[var(--noc-amber)]/30 bg-[var(--noc-amber)]/10 text-[var(--noc-amber)]">
            <ListChecks className="h-3.5 w-3.5" />
          </span>
          <div>
            <div className="text-[12px] font-bold text-white">Routing Rules</div>
            <div className="text-[10px] text-[var(--muted-foreground)]">
              Compiled from the visual flow above — these are evaluated top-down on every request
            </div>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ROUTING_RULES.map((r) => (
            <div
              key={r.id}
              className="noc-panel-2 group flex items-center justify-between gap-2 rounded-lg p-3 transition-colors hover:border-[var(--noc-amber)]/30"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-mono text-[10px] font-bold text-[var(--noc-amber)]">IF</span>
                <span className="truncate font-mono text-[11px] text-white/85">{r.expr}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <ArrowRight className="h-3 w-3 text-[var(--muted-foreground)]" />
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${targetToneCls[r.targetTone]}`}
                >
                  {r.target}
                </span>
                <button
                  type="button"
                  aria-label="Edit rule"
                  className="opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <Pencil className="h-3 w-3 text-[var(--muted-foreground)] hover:text-[var(--noc-cyan)]" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

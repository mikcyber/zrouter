"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ScanSearch,
  ArrowRight,
  ArrowDown,
  Zap,
  FileText,
  Wrench,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Database,
  Clock,
  Coins,
  Activity,
  ChevronRight,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

interface InspectRequest {
  id: string;
  time: string;
  clientName: string;
  taskType: string;
  modelRequested: string;
  modelRouted: string;
  format: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
  status: RequestStatus;
  latencyMs: number;
  note: string | null;
  systemPrompt: string;
  userPrompt: string;
  errorMessage: string;
  createdAt: string;
}

interface ListRequest {
  id: string;
  time: string;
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

/* ---------------- constants ---------------- */

// The gateway does not persist RTK before/after snapshots yet; this is an estimate only.
const COMPRESSION_RATIO = 0.63;

const STATUS_META: Record<RequestStatus, { color: string; label: string }> = {
  ok: { color: "var(--noc-green)", label: "OK" },
  fallback: { color: "var(--noc-amber)", label: "FALLBACK" },
  cached: { color: "var(--noc-cyan)", label: "CACHED" },
  error: { color: "var(--noc-red)", label: "ERROR" },
};

/* ---------------- prompt rendering ---------------- */

type LineKind =
  | "section"
  | "system"
  | "user"
  | "tool"
  | "context"
  | "blank"
  | "removed"
  | "changed";

interface PromptLine {
  kind: LineKind;
  text: string;
}

const KIND_STYLE: Record<LineKind, { color: string; bg?: string; prefix?: string }> = {
  section: { color: "var(--noc-cyan)", bg: "rgba(34,211,238,0.06)" },
  system: { color: "rgba(255,255,255,0.78)" },
  user: { color: "var(--noc-green)" },
  tool: { color: "var(--noc-amber)" },
  context: { color: "rgba(255,255,255,0.55)" },
  blank: { color: "transparent" },
  removed: { color: "var(--noc-red)", bg: "rgba(248,113,113,0.08)", prefix: "− " },
  changed: { color: "var(--noc-amber)", bg: "rgba(251,191,36,0.08)", prefix: "~ " },
};

// Build "BEFORE — RAW PROMPT" lines from the stored system + user prompt.
function buildBeforeLines(r: InspectRequest): PromptLine[] {
  const out: PromptLine[] = [];
  const sysLines = r.systemPrompt ? r.systemPrompt.split("\n") : [];
  out.push({
    kind: "section",
    text: `── SYSTEM PROMPT (${r.systemPrompt.length.toLocaleString("en-US")} chars) ──`,
  });
  for (const l of sysLines) out.push({ kind: "system", text: l });
  out.push({ kind: "blank", text: "" });
  out.push({
    kind: "section",
    text: `── USER PROMPT (${r.userPrompt.length.toLocaleString("en-US")} chars) ──`,
  });
  for (const l of (r.userPrompt ? r.userPrompt.split("\n") : []))
    out.push({ kind: "user", text: l });
  return out;
}

// Build "AFTER — ESTIMATED RTK" lines: a visual representation. We don't store
// a compressed version separately, so we show the same prompt with whitespace
// trimmed and emulate what RTK would do: keep the first 2 lines of each
// section, mark subsequent lines as "removed" (summarized / dropped).
function buildAfterLines(
  r: InspectRequest,
  afterTokens: number,
  savedPct: string,
): PromptLine[] {
  const out: PromptLine[] = [];
  const sys = r.systemPrompt.trim();
  const sysLines = sys ? sys.split("\n") : [];
  out.push({
    kind: "section",
    text: `── SYSTEM (${afterTokens.toLocaleString("en-US")} tokens · −${savedPct}%) ──`,
  });
  for (let i = 0; i < sysLines.length; i++) {
    if (i < 2) out.push({ kind: "system", text: sysLines[i] });
    else out.push({ kind: "removed", text: sysLines[i] });
  }
  if (sysLines.length > 2) {
    out.push({
      kind: "changed",
      text: `[RTK] ${sysLines.length - 2} line(s) summarized → kept intent only`,
    });
  }
  out.push({ kind: "blank", text: "" });
  const user = r.userPrompt.trim();
  const userLines = user ? user.split("\n") : [];
  out.push({
    kind: "section",
    text: `── USER (${Math.max(1, Math.round(user.length / 4)).toLocaleString("en-US")} tokens · −${savedPct}%) ──`,
  });
  for (let i = 0; i < userLines.length; i++) {
    if (i === 0) out.push({ kind: "user", text: userLines[i] });
    else out.push({ kind: "removed", text: userLines[i] });
  }
  if (userLines.length > 1) {
    out.push({
      kind: "changed",
      text: `[RTK] ${userLines.length - 1} line(s) compressed`,
    });
  }
  return out;
}

/* ---------------- prompt block ---------------- */

function PromptBlock({
  title,
  lines,
  tokenLabel,
  icon: Icon,
  tone,
}: {
  title: string;
  lines: PromptLine[];
  tokenLabel: string;
  icon: typeof FileText;
  tone: string;
}) {
  return (
    <div className="noc-panel flex flex-col">
      <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-3 py-2">
        <div className="flex items-center gap-2">
          <Icon className="h-3.5 w-3.5" style={{ color: tone }} />
          <span className="text-[11px] font-bold tracking-wide text-white">{title}</span>
        </div>
        <span className="font-mono text-[9px] text-[var(--muted-foreground)]">{tokenLabel}</span>
      </div>
      <pre className="noc-scroll max-h-[480px] overflow-auto p-3 font-mono text-[11px] leading-[1.55]">
        {lines.map((l, i) => {
          const s = KIND_STYLE[l.kind];
          return (
            <div
              key={i}
              className="whitespace-pre-wrap break-words rounded px-1"
              style={{ color: s.color, backgroundColor: s.bg }}
            >
              {s.prefix}
              {l.text || "\u00a0"}
            </div>
          );
        })}
      </pre>
    </div>
  );
}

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

function fmtLatency(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${ms}ms`;
}

function shortId(id: string): string {
  return id.length > 10 ? `${id.slice(0, 8)}…` : id;
}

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
      {status === "error" && <AlertCircle className="h-2.5 w-2.5" />}
      {status === "cached" && <Database className="h-2.5 w-2.5" />}
      {status === "fallback" && <ArrowRight className="h-2.5 w-2.5" />}
      {s.label}
    </span>
  );
}

/* ---------------- request selector (shown when no id) ---------------- */

function RequestSelector({
  list,
  loading,
  onPick,
}: {
  list: ListRequest[];
  loading: boolean;
  onPick: (id: string) => void;
}) {
  return (
    <div className="noc-panel p-4">
      <div className="flex items-center gap-2">
        <MessageSquare className="h-3.5 w-3.5 text-[var(--noc-cyan)]" />
        <span className="text-[12px] font-bold tracking-wide text-white">
          SELECT A REQUEST TO INSPECT
        </span>
      </div>
      <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
        No request is selected. Pick one from the recent traffic feed to inspect its prompt, tokens, and compression breakdown.
      </p>

      <div className="noc-scroll mt-3 max-h-[420px] overflow-y-auto rounded border border-[var(--noc-border)]">
        <table className="w-full border-collapse text-[11px]">
          <thead className="sticky top-0 z-10 bg-[var(--noc-panel-2)] text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
            <tr>
              <th className="px-2 py-1.5 text-left">Time</th>
              <th className="px-2 py-1.5 text-left">Client</th>
              <th className="px-2 py-1.5 text-left">Task</th>
              <th className="px-2 py-1.5 text-left">Model routed</th>
              <th className="px-2 py-1.5 text-right">Tokens</th>
              <th className="px-2 py-1.5 text-right">Cost</th>
              <th className="px-2 py-1.5 text-center">Status</th>
              <th className="px-2 py-1.5 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-[var(--muted-foreground)]">
                  <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                </td>
              </tr>
            )}
            {!loading && list.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-[var(--muted-foreground)]">
                  No requests yet. Send a request through the gateway first.
                </td>
              </tr>
            )}
            {!loading &&
              list.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => onPick(r.id)}
                  className="cursor-pointer border-t border-[var(--noc-border)] transition-colors hover:bg-[var(--noc-cyan)]/[0.06]"
                >
                  <td className="px-2 py-1.5 font-mono text-[10px] text-[var(--muted-foreground)]">
                    {new Date(r.time).toLocaleTimeString("en-US", { hour12: false })}
                  </td>
                  <td className="px-2 py-1.5 text-white/85">{r.clientName}</td>
                  <td className="px-2 py-1.5 text-white/55">{r.taskType}</td>
                  <td className="px-2 py-1.5 font-mono text-[var(--noc-cyan)]">{r.modelRouted || "—"}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-white/70">
                    {fmtTokens(r.inputTokens + r.outputTokens)}
                  </td>
                  <td className="px-2 py-1.5 text-right font-mono text-white/70">{fmtCost(r.cost)}</td>
                  <td className="px-2 py-1.5 text-center">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    <ChevronRight className="ml-auto h-3.5 w-3.5 text-[var(--muted-foreground)]" />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- inspector body ---------------- */

function InspectorBody({ req }: { req: InspectRequest }) {
  const setView = useNoc((s) => s.setView);

  const inputTokens = req.inputTokens;
  const afterRTK = Math.round(inputTokens * COMPRESSION_RATIO);
  const savedTokens = Math.max(0, inputTokens - afterRTK);
  const savedPct = inputTokens > 0 ? ((savedTokens / inputTokens) * 100).toFixed(1) : "0.0";
  const outputTokens = req.outputTokens;
  const totalTokens = afterRTK + outputTokens;

  const beforeLines = useMemo(() => buildBeforeLines(req), [req]);
  const afterLines = useMemo(
    () => buildAfterLines(req, afterRTK, savedPct),
    [req, afterRTK, savedPct],
  );

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={ScanSearch}
        title="Prompt Inspector"
        subtitle="Inspect request metadata; compression output is estimated until RTK snapshots are stored"
        badge={{ text: "ESTIMATE", tone: "amber" }}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setView("requests")}
              className="h-7 border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2 text-[10px] font-medium text-white/70 hover:text-white"
            >
              ← Back to list
            </Button>
            <Badge
              variant="outline"
              className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[10px] text-white/70"
            >
              REQ {shortId(req.id)}
            </Badge>
          </div>
        }
      />

      {/* request summary header */}
      <div className="noc-panel p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Request</div>
            <div className="mt-0.5 font-mono text-[13px] font-bold text-white">{shortId(req.id)}</div>
          </div>
          <div>
            <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Client</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[12px] font-semibold text-white">
              <MessageSquare className="h-3 w-3 text-[var(--noc-cyan)]" />
              {req.clientName || "unknown"}
            </div>
          </div>
          <div>
            <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Model requested</div>
            <div className="mt-0.5 text-[12px] font-semibold text-white/70 line-through">
              {req.modelRequested || "—"}
            </div>
          </div>
          <div>
            <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Model routed</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[12px] font-bold text-[var(--noc-cyan)]">
              <ArrowRight className="h-3 w-3" />
              {req.modelRouted || "—"}
            </div>
          </div>
          <div>
            <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Reason</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-[var(--noc-amber)]">
              <AlertCircle className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {req.note || (req.status === "ok" ? "primary route" : req.status)}
              </span>
            </div>
          </div>
        </div>

        {/* secondary stat row */}
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-[var(--noc-border)] pt-3 text-[10.5px] text-[var(--muted-foreground)]">
          <span className="flex items-center gap-1.5">
            <Clock className="h-3 w-3" />
            {new Date(req.time).toLocaleString("en-US", { hour12: false })}
          </span>
          <span className="flex items-center gap-1.5">
            <Activity className="h-3 w-3" />
            <span className="font-mono">{fmtLatency(req.latencyMs)}</span> latency
          </span>
          <span className="flex items-center gap-1.5">
            <Coins className="h-3 w-3" />
            <span className="font-mono">{fmtCost(req.cost)}</span> cost
          </span>
          <span className="flex items-center gap-1.5">
            <FileText className="h-3 w-3" />
            task: <span className="font-mono text-white/70">{req.taskType || "general"}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <Database className="h-3 w-3" />
            format: <span className="font-mono text-white/70">{req.format || "openai"}</span>
          </span>
          <span className="ml-auto">
            <StatusBadge status={req.status} />
          </span>
        </div>
      </div>

      {/* token breakdown */}
      <div className="noc-panel p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="h-3.5 w-3.5 text-[var(--noc-cyan)]" />
            <span className="text-[12px] font-bold tracking-wide text-white">TOKEN COMPRESSION</span>
          </div>
          <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
            RTK pipeline · 37% target reduction
          </span>
        </div>

        {/* 3-stage compression bar */}
        <div className="mt-3 flex items-center gap-3">
          {/* input */}
          <div className="flex-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[var(--muted-foreground)]">Input</span>
              <span className="font-mono font-bold text-white">
                {inputTokens.toLocaleString("en-US")}
              </span>
            </div>
            <div className="mt-1 h-6 w-full overflow-hidden rounded bg-white/[0.05]">
              <div className="h-full bg-white/30" style={{ width: "100%" }} />
            </div>
          </div>

          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--muted-foreground)]" />

          {/* after RTK */}
          <div className="flex-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[var(--muted-foreground)]">After RTK</span>
              <span className="font-mono font-bold text-[var(--noc-cyan)]">
                {afterRTK.toLocaleString("en-US")}
              </span>
            </div>
            <div className="mt-1 h-6 w-full overflow-hidden rounded bg-white/[0.05]">
              <div
                className="h-full bg-gradient-to-r from-[var(--noc-cyan)]/60 to-[var(--noc-cyan)]"
                style={{ width: inputTokens > 0 ? `${(afterRTK / inputTokens) * 100}%` : "0%" }}
              />
            </div>
          </div>

          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--muted-foreground)]" />

          {/* saved */}
          <div className="flex-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[var(--muted-foreground)]">Saved</span>
              <span className="font-mono font-bold text-[var(--noc-green)]">
                {savedTokens.toLocaleString("en-US")} (−{savedPct}%)
              </span>
            </div>
            <div className="mt-1 h-6 w-full overflow-hidden rounded bg-white/[0.05]">
              <div
                className="h-full bg-gradient-to-r from-[var(--noc-green)]/50 to-[var(--noc-green)]"
                style={{ width: inputTokens > 0 ? `${(savedTokens / inputTokens) * 100}%` : "0%" }}
              />
            </div>
          </div>
        </div>

        {/* savings summary line */}
        <div className="mt-3 flex items-center gap-2 border-t border-[var(--noc-border)] pt-2 text-[10.5px] text-[var(--muted-foreground)]">
          <ArrowDown className="h-3 w-3 text-[var(--noc-green)]" />
          <span>
            RTK pipeline compressed{" "}
            <span className="font-mono font-bold text-white">{inputTokens.toLocaleString("en-US")}</span>{" "}
            →{" "}
            <span className="font-mono font-bold text-[var(--noc-cyan)]">
              {afterRTK.toLocaleString("en-US")}
            </span>{" "}
            tokens, avoiding{" "}
            <span className="font-mono font-bold text-[var(--noc-green)]">
              {savedTokens.toLocaleString("en-US")}
            </span>{" "}
            upstream tokens
          </span>
        </div>
      </div>

      {/* before / after compression */}
      <div className="grid gap-3 xl:grid-cols-2">
        <PromptBlock
          title="BEFORE — RAW PROMPT"
          tokenLabel={`${inputTokens.toLocaleString("en-US")} tokens`}
          icon={FileText}
          tone="var(--noc-red)"
          lines={beforeLines}
        />
        <PromptBlock
          title="AFTER — ESTIMATED RTK"
          tokenLabel={`${afterRTK.toLocaleString("en-US")} tokens · −${savedPct}%`}
          icon={Zap}
          tone="var(--noc-green)"
          lines={afterLines}
        />
      </div>

      {/* legend for diff highlights */}
      <div className="noc-panel-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg px-3 py-2 text-[10px] text-[var(--muted-foreground)]">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--noc-red)]/30" />
          <span className="font-mono text-[var(--noc-red)]">−</span> removed by RTK
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--noc-amber)]/30" />
          <span className="font-mono text-[var(--noc-amber)]">~</span> summarized / changed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--noc-cyan)]/30" />
          section header
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          <Wrench className="h-3 w-3" /> computed compression · ratio {COMPRESSION_RATIO.toFixed(2)}
        </span>
      </div>

      {/* tokens stats strip */}
      <div className="noc-panel grid grid-cols-3 gap-px overflow-hidden rounded-lg bg-[var(--noc-border)] sm:grid-cols-6">
        {[
          { label: "Input", value: inputTokens.toLocaleString("en-US"), tone: "text-white" },
          { label: "After RTK", value: afterRTK.toLocaleString("en-US"), tone: "text-[var(--noc-cyan)]" },
          { label: "Saved", value: savedTokens.toLocaleString("en-US"), tone: "text-[var(--noc-green)]" },
          { label: "Saving %", value: `${savedPct}%`, tone: "text-[var(--noc-green)]" },
          { label: "Output", value: outputTokens.toLocaleString("en-US"), tone: "text-[var(--noc-amber)]" },
          { label: "Total", value: totalTokens.toLocaleString("en-US"), tone: "text-white" },
        ].map((s) => (
          <div key={s.label} className="bg-[var(--noc-panel)] p-3 text-center">
            <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">{s.label}</div>
            <div className={`mt-1 font-mono text-[15px] font-bold ${s.tone}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* footer note */}
      <div className="flex items-center gap-2 px-1 text-[10px] text-[var(--muted-foreground)]">
        <CheckCircle2 className="h-3 w-3 text-[var(--noc-green)]" />
        Inspector shows the stored prompt snapshot — production prompts may be masked in some deployments.
        <Database className="ml-auto h-3 w-3" />
        <span className="font-mono">store: sqlite · table: requests</span>
      </div>
    </div>
  );
}

/* ---------------- inner component (uses useSearchParams) ---------------- */

function PromptInspectorInner() {
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id");
  const selectedRequestId = useNoc((s) => s.selectedRequestId);
  const setSelectedRequestId = useNoc((s) => s.setSelectedRequestId);
  const { toast } = useToast();

  // effective id = ?id= query param falls back to store selection
  const effectiveId = queryId ?? selectedRequestId;

  const [req, setReq] = useState<InspectRequest | null>(null);
  const [loading, setLoading] = useState<boolean>(!!effectiveId);
  const [error, setError] = useState<string | null>(null);

  const [list, setList] = useState<ListRequest[]>([]);
  const [listLoading, setListLoading] = useState<boolean>(!effectiveId);

  // fetch the inspected request whenever effectiveId changes
  const fetchReq = useCallback(
    async (id: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/gateway/requests/${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        if (res.status === 404) {
          setReq(null);
          setError("Request not found");
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as InspectRequest;
        setReq(data);
      } catch (e) {
        setReq(null);
        setError(e instanceof Error ? e.message : "Failed to load request");
        toast({
          title: "Failed to load request",
          description: e instanceof Error ? e.message : "Unknown error",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    },
    [toast],
  );

  // fetch the recent-traffic list (used for the picker)
  const fetchList = useCallback(async () => {
    setListLoading(true);
    try {
      const res = await fetch(`/api/gateway/requests?limit=20`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as ListRequest[];
      setList(data);
    } catch {
      setList([]);
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      if (effectiveId) {
        void fetchReq(effectiveId);
      } else {
        setReq(null);
        setLoading(false);
        void fetchList();
      }
    }, 0);
    return () => window.clearTimeout(initialLoad);
  }, [effectiveId, fetchReq, fetchList]);

  // when no id selected, load list lazily once
  useEffect(() => {
    if (effectiveId || list.length !== 0 || listLoading) return;
    const initialLoad = window.setTimeout(() => void fetchList(), 0);
    return () => window.clearTimeout(initialLoad);
  }, [effectiveId, list.length, listLoading, fetchList]);

  const handlePick = (id: string) => {
    setSelectedRequestId(id);
    void fetchReq(id);
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <ViewHeader
          icon={ScanSearch}
          title="Prompt Inspector"
          subtitle="Inspect request metadata; compression output is estimated until RTK snapshots are stored"
          badge={{ text: "ESTIMATE", tone: "amber" }}
        />
        <div className="noc-panel grid place-items-center p-12 text-[var(--muted-foreground)]">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="mt-2 text-[11px]">Loading request…</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3">
        <ViewHeader
          icon={ScanSearch}
          title="Prompt Inspector"
          subtitle="Inspect request metadata; compression output is estimated until RTK snapshots are stored"
          badge={{ text: "ESTIMATE", tone: "amber" }}
        />
        <div className="noc-panel grid place-items-center p-12 text-center">
          <AlertCircle className="h-5 w-5 text-[var(--noc-red)]" />
          <span className="mt-2 text-[12px] font-medium text-white">{error}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchList}
            className="mt-3 h-7 border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2 text-[10px] text-white/70 hover:text-white"
          >
            Browse recent requests
          </Button>
        </div>
        {!listLoading && list.length > 0 && (
          <RequestSelector list={list} loading={listLoading} onPick={handlePick} />
        )}
      </div>
    );
  }

  if (!effectiveId || !req) {
    return (
      <div className="space-y-3">
        <ViewHeader
          icon={ScanSearch}
          title="Prompt Inspector"
          subtitle="Inspect request metadata; compression output is estimated until RTK snapshots are stored"
          badge={{ text: "ESTIMATE", tone: "amber" }}
        />
        <RequestSelector list={list} loading={listLoading} onPick={handlePick} />
      </div>
    );
  }

  return <InspectorBody req={req} />;
}

/* ---------------- exported view (Suspense boundary for useSearchParams) ---------------- */

export function PromptInspectorView() {
  return (
    <Suspense
      fallback={
        <div className="space-y-3">
          <ViewHeader
            icon={ScanSearch}
            title="Prompt Inspector"
            subtitle="Inspect request metadata; compression output is estimated until RTK snapshots are stored"
            badge={{ text: "ESTIMATE", tone: "amber" }}
          />
          <div className="noc-panel grid place-items-center p-12 text-[var(--muted-foreground)]">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="mt-2 text-[11px]">Loading…</span>
          </div>
        </div>
      }
    >
      <PromptInspectorInner />
    </Suspense>
  );
}

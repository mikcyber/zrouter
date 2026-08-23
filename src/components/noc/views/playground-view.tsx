"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlaskConical,
  Play,
  Loader2,
  ChevronDown,
  ChevronRight,
  Trash2,
  History,
  AlertCircle,
  Check,
  Clock,
  Coins,
  Cpu,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

/* ---------- types ---------- */
interface V1Model {
  id: string;
  owned_by: string;
}
interface ChatUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}
interface ChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
  usage?: ChatUsage;
  error?: { message?: string; type?: string };
}
interface HistoryEntry {
  id: number;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
  response: string;
  usage: ChatUsage | null;
  latencyMs: number;
  createdAt: number;
  error?: string;
}

/* ---------- helpers ---------- */
function fmtMs(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}
function fmtTime(t: number): string {
  const d = new Date(t);
  return d.toLocaleTimeString("en-US", { hour12: false });
}
function estimateCost(usage: ChatUsage | null, model: string): string {
  // free models — display $0.00
  if (model.includes("zai") || model.includes("ollama") || model.includes("local") || model.includes("deepseek")) {
    return "$0.00";
  }
  if (!usage) return "$0.00";
  // ballpark Claude/GPT rates
  const inRate = model.toLowerCase().includes("opus") ? 15 : model.toLowerCase().includes("sonnet") ? 3 : 5;
  const outRate = model.toLowerCase().includes("opus") ? 75 : model.toLowerCase().includes("sonnet") ? 15 : 15;
  const cost = (usage.prompt_tokens / 1_000_000) * inRate + (usage.completion_tokens / 1_000_000) * outRate;
  return `$${cost.toFixed(4)}`;
}

/* =================================================================
   Stat pill
   ================================================================= */
function StatPill({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Clock;
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2.5 py-1.5">
      <Icon className={`h-3 w-3 ${tone ?? "text-[var(--muted-foreground)]"}`} />
      <div className="min-w-0">
        <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">{label}</div>
        <div className="font-mono text-[12px] font-bold text-white">{value}</div>
      </div>
    </div>
  );
}

/* =================================================================
   Main view
   ================================================================= */
export function PlaygroundView() {
  const { toast } = useToast();

  const [models, setModels] = useState<V1Model[]>([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [model, setModel] = useState<string>("");

  const [systemPrompt, setSystemPrompt] = useState("");
  const [userPrompt, setUserPrompt] = useState("");
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(1024);
  const [showSystem, setShowSystem] = useState(false);

  const [sending, setSending] = useState(false);
  const [response, setResponse] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<ChatUsage | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [responseModel, setResponseModel] = useState<string>("");

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const historyIdRef = useRef(1);

  const fetchModels = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/models", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load models");
      const data = (await res.json()) as { data?: V1Model[] };
      const list = data.data ?? [];
      setModels(list);
      if (list.length > 0 && !model) setModel(list[0].id);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Failed to load models",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setModelsLoading(false);
    }
  }, [model, toast]);

  useEffect(() => {
    const initialLoad = window.setTimeout(fetchModels, 0);
    return () => window.clearTimeout(initialLoad);
  }, [fetchModels]);

  const canSend = useMemo(
    () => !sending && userPrompt.trim().length > 0 && !!model,
    [sending, userPrompt, model],
  );

  const handleSend = async () => {
    if (!canSend) return;
    setSending(true);
    setError(null);
    setResponse("");
    setUsage(null);
    setLatencyMs(null);
    setResponseModel("");

    const messages: Array<{ role: string; content: string }> = [];
    if (systemPrompt.trim()) messages.push({ role: "system", content: systemPrompt.trim() });
    messages.push({ role: "user", content: userPrompt.trim() });

    const t0 = performance.now();
    try {
      const res = await fetch("/api/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          maxTokens,
        }),
      });
      const data = (await res.json()) as ChatResponse;
      const latency = Math.round(performance.now() - t0);
      setLatencyMs(latency);

      if (!res.ok || data.error) {
        const errMsg = data.error?.message ?? `Request failed (HTTP ${res.status})`;
        setError(errMsg);
        // push failed attempt to history
        const entry: HistoryEntry = {
          id: historyIdRef.current++,
          model,
          systemPrompt: systemPrompt.trim(),
          userPrompt: userPrompt.trim(),
          temperature,
          maxTokens,
          response: "",
          usage: null,
          latencyMs: latency,
          createdAt: Date.now(),
          error: errMsg,
        };
        setHistory((h) => [entry, ...h].slice(0, 5));
        toast({
          variant: "destructive",
          title: "Request failed",
          description: errMsg,
        });
        return;
      }

      const content = data.choices?.[0]?.message?.content ?? "";
      const u = data.usage ?? null;
      setResponse(content);
      setUsage(u);
      setResponseModel(model);

      const entry: HistoryEntry = {
        id: historyIdRef.current++,
        model,
        systemPrompt: systemPrompt.trim(),
        userPrompt: userPrompt.trim(),
        temperature,
        maxTokens,
        response: content,
        usage: u,
        latencyMs: latency,
        createdAt: Date.now(),
      };
      setHistory((h) => [entry, ...h].slice(0, 5));
      toast({
        title: "Response received",
        description: `${model} · ${fmtMs(latency)} · ${u?.total_tokens ?? 0} tokens`,
      });
    } catch (e) {
      const latency = Math.round(performance.now() - t0);
      setLatencyMs(latency);
      const errMsg = e instanceof Error ? e.message : "Network error";
      setError(errMsg);
      toast({
        variant: "destructive",
        title: "Request failed",
        description: errMsg,
      });
    } finally {
      setSending(false);
    }
  };

  const handleReset = () => {
    setUserPrompt("");
    setSystemPrompt("");
    setResponse("");
    setError(null);
    setUsage(null);
    setLatencyMs(null);
    setResponseModel("");
    setTemperature(0.7);
    setMaxTokens(1024);
  };

  const handleReloadHistory = (entry: HistoryEntry) => {
    setModel(entry.model);
    setSystemPrompt(entry.systemPrompt);
    setUserPrompt(entry.userPrompt);
    setTemperature(entry.temperature);
    setMaxTokens(entry.maxTokens);
    setResponse(entry.response);
    setUsage(entry.usage);
    setLatencyMs(entry.latencyMs);
    setResponseModel(entry.model);
    setError(entry.error ?? null);
  };

  const handleClearHistory = () => {
    setHistory([]);
  };

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={FlaskConical}
        title="Playground"
        subtitle="Test prompts against any model instantly"
        badge={{ text: "LAB", tone: "amber" }}
        actions={
          <Button
            size="sm"
            variant="ghost"
            onClick={handleReset}
            disabled={sending}
            className="h-7 gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] font-medium text-white/80 hover:border-[var(--noc-cyan)]/30 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </Button>
        }
      />

      {/* main grid */}
      <div className="grid gap-3 lg:grid-cols-2">
        {/* LEFT: prompt panel */}
        <div className="noc-panel flex flex-col p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-[13px] font-bold tracking-tight text-white">
              <FlaskConical className="h-3.5 w-3.5 text-[var(--noc-amber)]" />
              Prompt
            </h3>
            <Badge variant="outline" className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[10px] text-white/70">
              {userPrompt.length} chars
            </Badge>
          </div>

          {/* system prompt collapsible */}
          <div className="mb-2">
            <button
              type="button"
              onClick={() => setShowSystem((s) => !s)}
              className="flex w-full items-center gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2.5 py-1.5 text-left text-[11px] font-medium text-white/80 transition-colors hover:border-[var(--noc-cyan)]/30"
            >
              {showSystem ? (
                <ChevronDown className="h-3 w-3 text-[var(--muted-foreground)]" />
              ) : (
                <ChevronRight className="h-3 w-3 text-[var(--muted-foreground)]" />
              )}
              System prompt
              {systemPrompt.trim() && !showSystem && (
                <span className="ml-auto text-[10px] text-[var(--noc-cyan)]">· set</span>
              )}
            </button>
            {showSystem && (
              <Textarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="You are a helpful assistant…"
                rows={3}
                className="mt-2 resize-none border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px] text-white"
              />
            )}
          </div>

          {/* user prompt */}
          <div className="mb-3 flex-1">
            <Label className="mb-1.5 block text-[11px] font-medium text-white/85">User prompt</Label>
            <Textarea
              value={userPrompt}
              onChange={(e) => setUserPrompt(e.target.value)}
              placeholder="Type your prompt here…"
              rows={12}
              className="resize-none border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px] text-white"
            />
          </div>

          {/* model + params */}
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <Label className="mb-1 block text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
                Model
              </Label>
              <Select value={model} onValueChange={setModel} disabled={modelsLoading}>
                <SelectTrigger className="h-8 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[12px] text-white">
                  <SelectValue placeholder={modelsLoading ? "Loading…" : "Pick a model"} />
                </SelectTrigger>
                <SelectContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-[12px] text-white">
                  {models.map((m) => (
                    <SelectItem key={m.id} value={m.id} className="text-[12px]">
                      <span className="font-medium text-white">{m.id}</span>
                      <span className="ml-2 text-[10px] text-[var(--muted-foreground)]">· {m.owned_by}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1 block text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
                Max tokens
              </Label>
              <Input
                type="number"
                min={1}
                max={32768}
                value={maxTokens}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n > 0) setMaxTokens(Math.min(32768, Math.floor(n)));
                }}
                className="h-8 border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px] text-white"
              />
            </div>
          </div>

          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between">
              <Label className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
                Temperature
              </Label>
              <span className="font-mono text-[12px] font-bold text-[var(--noc-cyan)]">
                {temperature.toFixed(2)}
              </span>
            </div>
            <Slider
              value={[temperature]}
              min={0}
              max={2}
              step={0.05}
              onValueChange={(v) => setTemperature(v[0] ?? 0.7)}
              className="w-full"
            />
            <div className="mt-1 flex justify-between text-[9px] text-[var(--muted-foreground)]">
              <span>deterministic</span>
              <span>balanced</span>
              <span>creative</span>
            </div>
          </div>

          {/* send */}
          <Button
            onClick={handleSend}
            disabled={!canSend}
            className="mt-4 h-9 gap-2 rounded-md bg-[var(--noc-cyan)] text-[12px] font-bold text-black hover:bg-[var(--noc-cyan)]/80"
          >
            {sending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Sending…
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                Send
              </>
            )}
          </Button>
        </div>

        {/* RIGHT: response panel */}
        <div className="noc-panel flex flex-col p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-[13px] font-bold tracking-tight text-white">
              <ArrowRight className="h-3.5 w-3.5 text-[var(--noc-green)]" />
              Response
            </h3>
            {responseModel && (
              <Badge variant="outline" className="border-[var(--noc-green)]/40 bg-[var(--noc-green)]/10 text-[10px] font-mono text-[var(--noc-green)]">
                {responseModel}
              </Badge>
            )}
          </div>

          {/* response area */}
          <div className="min-h-[260px] flex-1">
            {sending ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--noc-border)] bg-[var(--noc-panel-2)]/[0.4] text-[12px] text-[var(--muted-foreground)]">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--noc-cyan)]" />
                <span>Routing through gateway…</span>
                <span className="text-[10px]">Awaiting model response</span>
              </div>
            ) : error ? (
              <div className="flex flex-col gap-2 rounded-lg border border-[var(--noc-red)]/40 bg-[var(--noc-red)]/[0.08] p-3">
                <div className="flex items-center gap-2 text-[12px] font-bold text-[var(--noc-red)]">
                  <AlertCircle className="h-4 w-4" />
                  Error
                </div>
                <pre className="noc-scroll max-h-[300px] overflow-auto whitespace-pre-wrap break-words rounded bg-black/30 p-2 font-mono text-[11px] text-[var(--noc-red)]">
                  {error}
                </pre>
              </div>
            ) : response ? (
              <pre className="noc-scroll max-h-[420px] min-h-[260px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-3 font-mono text-[12px] leading-relaxed text-white/90">
                {response}
              </pre>
            ) : (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--noc-border)] bg-[var(--noc-panel-2)]/[0.4] text-center text-[12px] text-[var(--muted-foreground)]">
                <FlaskConical className="h-5 w-5 text-[var(--noc-amber)]" />
                <span>No response yet</span>
                <span className="max-w-xs text-[10px]">
                  Compose a prompt on the left and hit <span className="font-mono text-[var(--noc-cyan)]">Send</span> to route through the gateway.
                </span>
              </div>
            )}
          </div>

          {/* stats strip */}
          {(usage || latencyMs !== null) && !error && (
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--noc-border)] pt-3 sm:grid-cols-3 lg:grid-cols-6">
              <StatPill
                icon={Cpu}
                label="Input"
                value={usage ? usage.prompt_tokens.toLocaleString("en-US") : "—"}
                tone="text-[var(--noc-cyan)]"
              />
              <StatPill
                icon={ArrowRight}
                label="Output"
                value={usage ? usage.completion_tokens.toLocaleString("en-US") : "—"}
                tone="text-[var(--noc-green)]"
              />
              <StatPill
                icon={Check}
                label="Total"
                value={usage ? usage.total_tokens.toLocaleString("en-US") : "—"}
              />
              <StatPill
                icon={Clock}
                label="Latency"
                value={latencyMs !== null ? fmtMs(latencyMs) : "—"}
                tone="text-[var(--noc-amber)]"
              />
              <StatPill
                icon={FlaskConical}
                label="Model"
                value={responseModel || "—"}
              />
              <StatPill
                icon={Coins}
                label="Cost"
                value={estimateCost(usage, responseModel)}
                tone="text-[var(--noc-green)]"
              />
            </div>
          )}
        </div>
      </div>

      {/* History */}
      <div className="noc-panel p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-[13px] font-bold tracking-tight text-white">
            <History className="h-3.5 w-3.5 text-[var(--noc-cyan)]" />
            History
            <Badge variant="outline" className="ml-1 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[9px] text-white/70">
              last 5
            </Badge>
          </h3>
          {history.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={handleClearHistory}
              className="h-7 gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[10px] font-medium text-white/60 hover:border-[var(--noc-red)]/40 hover:text-[var(--noc-red)]"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </Button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--noc-border)] px-4 py-6 text-center text-[11px] text-[var(--muted-foreground)]">
            No history yet. Send a prompt to start your local session log.
          </div>
        ) : (
          <div className="noc-scroll max-h-96 space-y-2 overflow-y-auto">
            {history.map((entry) => (
              <button
                key={entry.id}
                onClick={() => handleReloadHistory(entry)}
                className="block w-full rounded-lg border border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-2.5 text-left transition-colors hover:border-[var(--noc-cyan)]/40 hover:bg-[var(--noc-cyan)]/[0.04]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
                      {fmtTime(entry.createdAt)}
                    </span>
                    <Badge
                      variant="outline"
                      className={`border-[var(--noc-border)] px-1.5 py-0 text-[9px] font-medium ${
                        entry.error
                          ? "bg-[var(--noc-red)]/10 text-[var(--noc-red)]"
                          : "bg-[var(--noc-green)]/10 text-[var(--noc-green)]"
                      }`}
                    >
                      {entry.model}
                    </Badge>
                    {entry.error ? (
                      <span className="text-[10px] text-[var(--noc-red)]">failed</span>
                    ) : (
                      <span className="text-[10px] text-[var(--muted-foreground)]">
                        {entry.usage?.total_tokens ?? 0} tok · {fmtMs(entry.latencyMs)}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-[var(--muted-foreground)] group-hover:text-[var(--noc-cyan)]">
                    reload →
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-white/80">
                  {entry.userPrompt || <span className="italic text-[var(--muted-foreground)]">(empty prompt)</span>}
                </div>
                {!entry.error && entry.response && (
                  <div className="mt-0.5 truncate text-[10px] text-[var(--muted-foreground)]">
                    → {entry.response.slice(0, 120)}
                    {entry.response.length > 120 ? "…" : ""}
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

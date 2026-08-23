"use client";

import { useEffect, useState } from "react";
import { Gauge, Play, Trophy, RotateCw, CheckCircle2, Loader2, Crown, AlertTriangle, XCircle } from "lucide-react";
import { useNoc } from "@/lib/noc/store";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

interface RealModel {
  id: string;
  name: string;
  alias: string | null;
  providerName: string;
  providerId: string;
  enabled: boolean;
}

interface BenchResult {
  modelId: string;
  modelName: string;
  providerName: string;
  ok: boolean;
  quality: number;
  latency: number; // seconds
  tokens: number;
  cost: number;
  score: number;
  content: string;
  error?: string;
}

// Cumulative leaderboard (visual historical context — not yet persisted to DB)
const LEADERBOARD = [
  { model: "Claude Opus", wins: 47, losses: 12, rate: 79.7 },
  { model: "GPT Codex", wins: 41, losses: 18, rate: 69.5 },
  { model: "Gemini Pro", wins: 33, losses: 26, rate: 55.9 },
  { model: "DeepSeek V3", wins: 28, losses: 31, rate: 47.5 },
  { model: "Gemini Flash", wins: 19, losses: 40, rate: 32.2 },
];

const DEFAULT_PROMPT =
  "Build REST API in Golang with JWT authentication, refresh tokens, role-based access control, and PostgreSQL storage.";

export function BenchmarkView() {
  const setView = useNoc((s) => s.setView);
  const { toast } = useToast();
  const [models, setModels] = useState<RealModel[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<BenchResult[] | null>(null);
  const [winner, setWinner] = useState<string | null>(null);

  // Fetch real models from the gateway
  useEffect(() => {
    fetch("/api/gateway/models")
      .then((r) => r.json())
      .then((data) => {
        const list: RealModel[] = (data ?? []).map((m: any) => ({
          id: m.id,
          name: m.name,
          alias: m.alias,
          providerName: m.providerName ?? m.provider?.name ?? "",
          providerId: m.providerId,
          enabled: m.enabled,
        }));
        const enabled = list.filter((m) => m.enabled);
        setModels(enabled);
        // pre-select first 2
        setSelected(new Set(enabled.slice(0, 2).map((m) => m.id)));
      })
      .catch(() => {
        toast({ variant: "destructive", title: "Failed to load models", description: "Is the gateway running?" });
      });
  }, [toast]);

  const toggle = (id: string) => {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const run = async () => {
    if (selected.size === 0 || running) return;
    setRunning(true);
    setResults(null);
    setWinner(null);
    try {
      const resp = await fetch("/api/gateway/benchmark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, modelIds: Array.from(selected) }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error ?? `HTTP ${resp.status}`);
      }
      const res: BenchResult[] = data.results ?? [];
      setResults(res);
      const w = res.find((r) => r.ok);
      if (w) setWinner(w.modelId);
      toast({
        title: "Benchmark complete",
        description: w ? `Winner: ${w.modelName} (score ${w.score})` : "No model succeeded",
      });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Benchmark failed", description: e.message });
    } finally {
      setRunning(false);
    }
  };

  const reset = () => {
    setResults(null);
    setWinner(null);
  };

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Gauge}
        title="Benchmark Lab"
        subtitle="Run the same prompt against multiple models — real calls, real grading, real comparison"
        badge={{ text: "LAB", tone: "amber" }}
      />

      {/* test prompt panel */}
      <div className="noc-panel p-4">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded bg-[var(--noc-amber)]/15 text-[var(--noc-amber)]">
              <Play className="h-3 w-3" />
            </span>
            <span className="text-[12px] font-bold uppercase tracking-wide text-white">Test Prompt</span>
          </div>
          <span className="text-[10px] text-[var(--muted-foreground)]">{prompt.length} chars</span>
        </div>
        <Textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          className="resize-none border-[var(--noc-border)] bg-[var(--noc-panel-2)] font-mono text-[12px] text-white/90 focus-visible:border-[var(--noc-cyan)]/50 focus-visible:ring-[var(--noc-cyan)]/20"
        />
        {/* model selectors */}
        <div className="mt-3">
          <div className="mb-1.5 text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
            Models to benchmark ({selected.size} selected · {models.length} available)
          </div>
          {models.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--noc-border)] p-3 text-center text-[11px] text-[var(--muted-foreground)]">
              No models configured. Add providers + models in the Providers page first.
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {models.map((m) => {
                const isOn = selected.has(m.id);
                return (
                  <button
                    key={m.id}
                    onClick={() => toggle(m.id)}
                    className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-all ${
                      isOn
                        ? "border-[var(--noc-cyan)]/50 bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]"
                        : "border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[var(--muted-foreground)] hover:text-white"
                    }`}
                  >
                    {m.name}
                    <span className="text-[9px] opacity-60">· {m.providerName}</span>
                    {isOn && <CheckCircle2 className="h-3 w-3" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Button
            onClick={run}
            disabled={running || selected.size === 0 || models.length === 0}
            className="border-[var(--noc-amber)]/40 bg-[var(--noc-amber)]/15 text-[var(--noc-amber)] hover:bg-[var(--noc-amber)]/25 disabled:opacity-40"
          >
            {running ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-1.5 h-3.5 w-3.5" />}
            {running ? "Running real models…" : "Run Benchmark"}
          </Button>
          {results && (
            <Button
              onClick={reset}
              variant="outline"
              className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-white/80 hover:text-white"
            >
              <RotateCw className="mr-1.5 h-3.5 w-3.5" /> Reset
            </Button>
          )}
          <span className="ml-auto text-[10px] text-[var(--muted-foreground)]">
            {running ? "calling each model in parallel + ZAI grading quality…" : results ? "complete" : "ready"}
          </span>
        </div>
      </div>

      {/* results table */}
      <div className="noc-panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[var(--noc-amber)]" />
            <span className="text-[12px] font-bold tracking-wide text-white">RESULTS</span>
          </div>
          {winner && (
            <Badge className="border-0 bg-[var(--noc-amber)]/20 text-[var(--noc-amber)]">
              <Crown className="mr-1 h-3 w-3" /> Winner: {results?.find((r) => r.modelId === winner)?.modelName}
            </Badge>
          )}
        </div>

        {running && (
          <div className="p-6">
            <div className="mb-3 flex items-center gap-2 text-[11px] text-[var(--noc-cyan)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Calling {selected.size} models in parallel — each response is then graded by the ZAI judge for quality…
            </div>
            <div className="space-y-2">
              {models
                .filter((m) => selected.has(m.id))
                .map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center gap-3 rounded-md border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] px-3 py-2"
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--noc-cyan)]" />
                    <span className="text-[12px] font-medium text-white">{m.name}</span>
                    <span className="text-[10px] text-[var(--muted-foreground)]">· {m.providerName}</span>
                    <span className="ml-auto font-mono text-[10px] text-[var(--muted-foreground)]">
                      streaming response…
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {!running && !results && (
          <div className="p-10 text-center">
            <Gauge className="mx-auto h-10 w-10 text-[var(--muted-foreground)]/40" strokeWidth={1.4} />
            <p className="mt-2 text-[12px] text-[var(--muted-foreground)]">
              Select models above and click <span className="font-semibold text-white">Run Benchmark</span> to compare.
            </p>
            <p className="mt-1 text-[10px] text-[var(--muted-foreground)]/70">
              Each model receives the same prompt in parallel. Quality is graded by the built-in ZAI judge (0-100).
            </p>
          </div>
        )}

        {results && (
          <div className="noc-scroll overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-[var(--noc-panel)] text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
                <tr className="border-b border-[var(--noc-border)]">
                  <th className="px-3 py-2 font-medium">Rank</th>
                  <th className="px-2 py-2 font-medium">Model</th>
                  <th className="px-2 py-2 text-right font-medium">Quality</th>
                  <th className="px-2 py-2 text-right font-medium">Latency</th>
                  <th className="px-2 py-2 text-right font-medium">Tokens</th>
                  <th className="px-2 py-2 text-right font-medium">Cost</th>
                  <th className="px-2 py-2 text-right font-medium">Score</th>
                  <th className="px-3 py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="text-[12px]">
                {results.map((r, i) => {
                  const isWinner = i === 0 && r.ok;
                  return (
                    <tr
                      key={r.modelId}
                      className={`border-b border-[var(--noc-border-soft)] ${
                        !r.ok
                          ? "bg-[var(--noc-red)]/[0.04]"
                          : isWinner
                            ? "bg-[var(--noc-amber)]/[0.05]"
                            : ""
                      }`}
                    >
                      <td className="px-3 py-2.5">
                        <span
                          className={`grid h-6 w-6 place-items-center rounded text-[11px] font-bold ${
                            isWinner
                              ? "bg-[var(--noc-amber)]/25 text-[var(--noc-amber)] glow-amber"
                              : !r.ok
                                ? "bg-[var(--noc-red)]/15 text-[var(--noc-red)]"
                                : i === 1
                                  ? "bg-white/10 text-white/70"
                                  : i === 2
                                    ? "bg-[var(--noc-amber)]/10 text-[var(--noc-amber)]/70"
                                    : "bg-white/5 text-[var(--muted-foreground)]"
                          }`}
                        >
                          {!r.ok ? <XCircle className="h-3 w-3" /> : isWinner ? <Crown className="h-3 w-3" /> : i + 1}
                        </span>
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="font-semibold text-white">{r.modelName}</div>
                        <div className="text-[10px] text-[var(--muted-foreground)]">{r.providerName}</div>
                        {!r.ok && r.error && (
                          <div className="mt-0.5 flex items-center gap-1 text-[9px] text-[var(--noc-red)]">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            <span className="truncate">{r.error.slice(0, 80)}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-white/80">
                        {r.ok ? r.quality : "—"}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-white/80">
                        {r.ok ? `${r.latency}s` : "—"}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-white/80">
                        {r.ok ? (r.tokens >= 1000 ? `${(r.tokens / 1000).toFixed(1)}K` : r.tokens) : "—"}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-[var(--noc-amber)]">
                        {r.ok ? `$${r.cost.toFixed(2)}` : "—"}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <span className="font-mono text-[14px] font-bold text-[var(--noc-cyan)]">
                          {r.ok ? r.score : "—"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {isWinner ? (
                          <Button
                            size="sm"
                            onClick={() => setView("profiles")}
                            className="border-[var(--noc-green)]/40 bg-[var(--noc-green)]/15 text-[var(--noc-green)] hover:bg-[var(--noc-green)]/25"
                          >
                            <CheckCircle2 className="mr-1 h-3 w-3" /> Open Profiles
                          </Button>
                        ) : r.ok ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-[var(--muted-foreground)] hover:text-white"
                            onClick={() => setView("models")}
                          >
                            Inspect
                          </Button>
                        ) : (
                          <span className="text-[10px] text-[var(--noc-red)]">failed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* leaderboard */}
      <div className="noc-panel overflow-hidden">
        <div className="flex items-center gap-2 border-b border-[var(--noc-border)] px-4 py-2.5">
          <Trophy className="h-4 w-4 text-[var(--noc-amber)]" />
          <span className="text-[12px] font-bold tracking-wide text-white">CUMULATIVE LEADERBOARD <span className="text-[10px] font-normal text-[var(--noc-amber)]">(DEMO)</span></span>
          <span className="ml-auto text-[10px] text-[var(--muted-foreground)]">not persisted</span>
        </div>
        <div className="p-3">
          <div className="space-y-1.5">
            {LEADERBOARD.map((row, i) => {
              const maxWins = LEADERBOARD[0].wins;
              return (
                <div
                  key={row.model}
                  className="flex items-center gap-3 rounded-md border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] px-3 py-2"
                >
                  <span
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded text-[10px] font-bold ${
                      i === 0 ? "bg-[var(--noc-amber)]/20 text-[var(--noc-amber)]" : "bg-white/5 text-[var(--muted-foreground)]"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className="w-32 shrink-0 truncate text-[12px] font-semibold text-white">{row.model}</span>
                  <div className="flex-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[var(--noc-amber)] to-[var(--noc-cyan)]"
                        style={{ width: `${(row.wins / maxWins) * 100}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                    <span className="text-[var(--noc-green)]">{row.wins}W</span>
                    <span className="text-[var(--noc-red)]">{row.losses}L</span>
                    <span className="w-12 text-right font-bold text-white">{row.rate}%</span>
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

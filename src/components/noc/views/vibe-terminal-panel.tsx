"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2, Plus, RefreshCw, Square, Terminal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

interface TerminalSession {
  id: string;
  label: string;
  command: string;
  workspace: string;
  state: "running" | "exited" | "failed" | "stopped";
  pid?: number;
  output: string;
  startedAt: string;
  endedAt?: string;
  exitCode?: number | null;
}

const PRESETS = [
  { label: "Frontend", command: "npm run dev" },
  { label: "Backend", command: "npm run dev" },
  { label: "Build log", command: "npm run build" },
];

const stateTone: Record<TerminalSession["state"], string> = {
  running: "bg-[var(--noc-green)]/15 text-[var(--noc-green)]",
  exited: "bg-white/5 text-white/55",
  failed: "bg-[var(--noc-red)]/15 text-[var(--noc-red)]",
  stopped: "bg-[var(--noc-amber)]/15 text-[var(--noc-amber)]",
};

export function VibeTerminalPanel({ workspaceSelected }: { workspaceSelected: boolean }) {
  const { toast } = useToast();
  const [sessions, setSessions] = useState<TerminalSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [label, setLabel] = useState("Frontend");
  const [command, setCommand] = useState("npm run dev");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/gateway/vibe/terminal", { cache: "no-store" });
      const data = await response.json();
      if (!data.ok) throw new Error(data.error ?? "Terminal status unavailable");
      const next = data.sessions as TerminalSession[];
      setSessions(next);
      setActiveId((current) => current && next.some((session) => session.id === current) ? current : (next.at(-1)?.id ?? null));
    } catch (error: any) {
      toast({ variant: "destructive", title: "Virtual Terminal unavailable", description: error.message });
    }
  }, [toast]);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const interval = window.setInterval(() => void refresh(), 2_500);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [refresh, workspaceSelected]);

  const active = useMemo(() => sessions.find((session) => session.id === activeId) ?? null, [sessions, activeId]);

  const start = async (nextLabel = label, nextCommand = command) => {
    if (!workspaceSelected) return;
    const cleanLabel = nextLabel.trim();
    const cleanCommand = nextCommand.trim();
    if (!cleanLabel || !cleanCommand) return;
    const confirmed = window.confirm(`Start terminal tab "${cleanLabel}"?\n\nCommand: ${cleanCommand}\n\nThis runs the selected workspace package script using the operating-system permissions of Z.ROUTER. Review package.json before continuing.`);
    if (!confirmed) return;

    setBusy(true);
    try {
      const response = await fetch("/api/gateway/vibe/terminal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", confirmed: true, label: cleanLabel, command: cleanCommand }),
      });
      const data = await response.json();
      if (!data.ok) throw new Error(data.error ?? "Terminal could not start");
      setSessions((current) => [...current, data.session]);
      setActiveId(data.session.id);
      toast({ title: `Terminal started: ${data.session.label}`, description: data.session.command });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Terminal start failed", description: error.message });
    } finally {
      setBusy(false);
    }
  };

  const stop = async (id: string) => {
    setBusy(true);
    try {
      const response = await fetch("/api/gateway/vibe/terminal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop", id }),
      });
      const data = await response.json();
      if (!data.ok) throw new Error(data.error ?? "Terminal could not stop");
      setSessions((current) => current.map((session) => session.id === id ? data.session : session));
      toast({ title: "Terminal stopped" });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Terminal stop failed", description: error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="noc-panel overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--noc-border)] p-3">
        <Terminal className="h-4 w-4 text-[var(--noc-amber)]" />
        <span className="text-[11px] font-bold uppercase tracking-wide text-white">Virtual Terminal</span>
        <span className="text-[9px] text-[var(--muted-foreground)]">Up to 4 managed tabs</span>
        <Button size="sm" variant="ghost" onClick={() => void refresh()} disabled={busy} className="ml-auto h-6 px-2 text-[10px] text-[var(--noc-cyan)] hover:text-white"><RefreshCw className="mr-1 h-3 w-3" />Refresh</Button>
      </div>

      <div className="grid gap-3 p-3 lg:grid-cols-[250px_minmax(0,1fr)]">
        <div className="space-y-2">
          <div className="rounded-md border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] p-2">
            <p className="mb-2 text-[9px] font-semibold uppercase tracking-wide text-white/65">New managed tab</p>
            <input value={label} onChange={(event) => setLabel(event.target.value)} maxLength={32} disabled={busy || !workspaceSelected} placeholder="Frontend" className="mb-1.5 w-full rounded border border-[var(--noc-border)] bg-[var(--noc-bg)] px-2 py-1 text-[10px] text-white placeholder:text-white/35 focus:border-[var(--noc-amber)]/45 focus:outline-none" />
            <input value={command} onChange={(event) => setCommand(event.target.value)} disabled={busy || !workspaceSelected} placeholder="npm run dev" className="w-full rounded border border-[var(--noc-border)] bg-[var(--noc-bg)] px-2 py-1 font-mono text-[10px] text-white placeholder:text-white/35 focus:border-[var(--noc-amber)]/45 focus:outline-none" />
            <Button size="sm" onClick={() => void start()} disabled={busy || !workspaceSelected || sessions.filter((session) => session.state === "running").length >= 4} className="mt-2 h-6 w-full bg-[var(--noc-amber)]/15 px-2 text-[10px] text-[var(--noc-amber)] hover:bg-[var(--noc-amber)]/25 disabled:opacity-40">
              {busy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Plus className="mr-1 h-3 w-3" />}Start tab
            </Button>
          </div>

          <div className="grid gap-1">
            {PRESETS.map((preset) => <button key={preset.label} onClick={() => { setLabel(preset.label); setCommand(preset.command); }} disabled={busy || !workspaceSelected} className="rounded border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] px-2 py-1.5 text-left text-[10px] text-white/70 hover:border-[var(--noc-amber)]/35 hover:text-white disabled:opacity-40"><span className="block font-medium">{preset.label}</span><span className="font-mono text-[9px] text-white/40">{preset.command}</span></button>)}
          </div>
        </div>

        <div className="min-w-0 rounded-md border border-[var(--noc-border-soft)] bg-[#0d1117]">
          <div className="noc-scroll flex overflow-x-auto border-b border-white/10">
            {sessions.length === 0 ? <span className="px-3 py-2 text-[10px] text-white/40">No terminal tabs yet</span> : sessions.map((session) => (
              <button key={session.id} onClick={() => setActiveId(session.id)} className={`flex shrink-0 items-center gap-1.5 border-r border-white/10 px-2.5 py-2 text-[10px] ${activeId === session.id ? "bg-white/[0.07] text-white" : "text-white/50 hover:bg-white/[0.04] hover:text-white/80"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${session.state === "running" ? "bg-[var(--noc-green)]" : session.state === "failed" ? "bg-[var(--noc-red)]" : "bg-white/35"}`} />
                {session.label}
                {session.state === "running" && <span onClick={(event) => { event.stopPropagation(); void stop(session.id); }} className="ml-1 grid h-4 w-4 place-items-center rounded text-white/45 hover:bg-white/10 hover:text-[var(--noc-red)]" title="Stop terminal"><X className="h-3 w-3" /></span>}
              </button>
            ))}
          </div>

          {active ? (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-1.5 text-[9px]">
                <Badge className={`border-0 px-1.5 py-0 text-[9px] ${stateTone[active.state]}`}>{active.state}</Badge>
                <span className="font-mono text-white/60">{active.command}</span>
                {active.pid && <span className="text-white/35">PID {active.pid}</span>}
                {active.state === "running" && <Button size="sm" variant="ghost" onClick={() => void stop(active.id)} disabled={busy} className="ml-auto h-5 px-1.5 text-[9px] text-[var(--noc-red)] hover:bg-[var(--noc-red)]/10"><Square className="mr-1 h-2.5 w-2.5" />Stop</Button>}
              </div>
              <pre className="noc-scroll h-56 overflow-auto p-3 font-mono text-[10px] leading-relaxed text-white/70">{active.output || "Waiting for process output..."}</pre>
            </>
          ) : (
            <div className="flex h-56 items-center justify-center p-5 text-center text-[10px] text-white/40">Start a frontend, backend, or build tab to monitor its bounded process output.</div>
          )}
        </div>
      </div>

      <div className="flex items-start gap-1.5 border-t border-[var(--noc-border)] bg-[var(--noc-amber)]/[0.04] px-3 py-2 text-[9px] leading-relaxed text-white/45"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-[var(--noc-amber)]" />This is a managed script runner, not an unrestricted shell. Commands must match <code>&lt;manager&gt; run &lt;script&gt;</code> defined in the selected workspace <code>package.json</code>; each start needs user approval. Package scripts still execute with the OS permissions of Z.ROUTER, so use a low-privilege developer account and review project scripts before running them.</div>
    </section>
  );
}

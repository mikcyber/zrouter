"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, CircleAlert, ClipboardCheck, Play, RefreshCw, Square, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

interface CatalogAction { id: string; label: string; risk: string; summary: string; commandSummary: string; requiresToolchain: string[] }
interface ProjectData { project: { id: string; name: string } | null; actions: CatalogAction[] }
interface Approval { id: string; actionId: string; riskClass: string; status: string; payloadJson: string; createdAt: string }
interface Run { id: string; actionId: string; label: string; kind: string; state: string; commandSummary: string; logTail: string; startedAt?: string; finishedAt?: string; exitCode?: number | null }

const stateTone: Record<string, string> = { pending: "bg-[var(--noc-amber)]/15 text-[var(--noc-amber)]", approved: "bg-[var(--noc-green)]/15 text-[var(--noc-green)]", rejected: "bg-[var(--noc-red)]/15 text-[var(--noc-red)]", running: "bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)]", succeeded: "bg-[var(--noc-green)]/15 text-[var(--noc-green)]", failed: "bg-[var(--noc-red)]/15 text-[var(--noc-red)]", stopped: "bg-[var(--noc-amber)]/15 text-[var(--noc-amber)]", interrupted: "bg-white/5 text-white/55" };

export function VibeActionConsolePanel({ workspaceSelected }: { workspaceSelected: boolean }) {
  const { toast } = useToast();
  const [project, setProject] = useState<ProjectData>({ project: null, actions: [] });
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [busy, setBusy] = useState(false);
  const [selectedRun, setSelectedRun] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const projectResponse = await fetch("/api/gateway/vibe/projects", { cache: "no-store" });
      const projectData = await projectResponse.json();
      if (!projectData.ok) throw new Error(projectData.error ?? "Project catalog unavailable");
      setProject(projectData);
      if (!projectData.project?.id) { setApprovals([]); setRuns([]); return; }
      const consoleResponse = await fetch(`/api/gateway/vibe/actions?projectId=${encodeURIComponent(projectData.project.id)}`, { cache: "no-store" });
      const consoleData = await consoleResponse.json();
      if (!consoleData.ok) throw new Error(consoleData.error ?? "Action Console unavailable");
      setApprovals(consoleData.approvals ?? []); setRuns(consoleData.runs ?? []);
    } catch (error: any) { toast({ variant: "destructive", title: "Action Console unavailable", description: error.message }); }
  }, [toast]);

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(initialRefresh);
  }, [refresh, workspaceSelected]);
  useEffect(() => { const timer = window.setInterval(() => void refresh(), 2_500); return () => window.clearInterval(timer); }, [refresh]);

  const activeRun = useMemo(() => runs.find((run) => run.id === selectedRun) ?? runs.find((run) => run.state === "running") ?? runs[0] ?? null, [runs, selectedRun]);
  const request = async (action: CatalogAction) => {
    if (!project.project || action.risk === "static") return;
    setBusy(true);
    try {
      const response = await fetch("/api/gateway/vibe/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "request", projectId: project.project.id, actionId: action.id }) });
      const data = await response.json(); if (!data.ok) throw new Error(data.error ?? "Action request failed");
      toast({ title: "Approval requested", description: `${action.label} is waiting for explicit approval.` }); await refresh();
    } catch (error: any) { toast({ variant: "destructive", title: "Action request failed", description: error.message }); } finally { setBusy(false); }
  };
  const approve = async (approval: Approval) => {
    let payload: { command?: string } = {}; try { payload = JSON.parse(approval.payloadJson); } catch { /* server still verifies payload hash */ }
    if (!window.confirm(`Start approved action?\n\n${payload.command ?? approval.actionId}\n\nThis runs with the local Z.ROUTER account and cannot be changed after approval.`)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/gateway/vibe/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "approve", approvalId: approval.id, confirmed: true }) });
      const data = await response.json(); if (!data.ok) throw new Error(data.error ?? "Action could not start");
      setSelectedRun(data.run.id); toast({ title: "Action started", description: data.run.commandSummary }); await refresh();
    } catch (error: any) { toast({ variant: "destructive", title: "Action start failed", description: error.message }); } finally { setBusy(false); }
  };
  const reject = async (approvalId: string) => {
    setBusy(true); try { const response = await fetch("/api/gateway/vibe/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reject", approvalId }) }); const data = await response.json(); if (!data.ok) throw new Error(data.error ?? "Action rejection failed"); await refresh(); } catch (error: any) { toast({ variant: "destructive", title: "Action rejection failed", description: error.message }); } finally { setBusy(false); }
  };
  const stop = async (runId: string) => {
    setBusy(true); try { const response = await fetch("/api/gateway/vibe/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "stop", runId }) }); const data = await response.json(); if (!data.ok) throw new Error(data.error ?? "Action stop failed"); await refresh(); } catch (error: any) { toast({ variant: "destructive", title: "Action stop failed", description: error.message }); } finally { setBusy(false); }
  };

  return <section className="noc-panel overflow-hidden"><div className="flex flex-wrap items-center gap-2 border-b border-[var(--noc-border)] p-3"><Terminal className="h-4 w-4 text-[var(--noc-amber)]" /><span className="text-[11px] font-bold uppercase tracking-wide text-white">Action Console</span><span className="text-[9px] text-[var(--muted-foreground)]">catalog → approval → action run</span><Button size="sm" variant="ghost" onClick={() => void refresh()} disabled={busy} className="ml-auto h-6 px-2 text-[10px] text-[var(--noc-cyan)] hover:text-white"><RefreshCw className="mr-1 h-3 w-3" />Refresh</Button></div>
    {!workspaceSelected || !project.project ? <div className="p-3 text-[10px] text-white/45">Select a registered local project before requesting a platform action.</div> : <div className="grid gap-3 p-3 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,0.8fr)_minmax(0,1.35fr)]"><div className="space-y-1.5"><p className="text-[9px] font-semibold uppercase tracking-wide text-white/65">Approved actions for {project.project.name}</p>{project.actions.filter((action) => action.risk !== "static").map((action) => <div key={action.id} className="rounded border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] p-2"><div className="flex gap-1"><span className="min-w-0 flex-1 text-[10px] font-medium text-white">{action.label}</span><Badge className="border-0 bg-white/5 px-1 py-0 text-[8px] text-white/55">{action.risk}</Badge></div><p className="mt-0.5 text-[9px] text-white/45">{action.summary}</p><p className="mt-1 break-all font-mono text-[8px] text-[var(--noc-cyan)]">{action.commandSummary}</p><Button size="sm" onClick={() => void request(action)} disabled={busy} className="mt-1.5 h-6 w-full bg-[var(--noc-amber)]/15 px-2 text-[9px] text-[var(--noc-amber)] hover:bg-[var(--noc-amber)]/25"><ClipboardCheck className="mr-1 h-3 w-3" />Request approval</Button></div>)}</div>
      <div className="space-y-1.5"><p className="text-[9px] font-semibold uppercase tracking-wide text-white/65">Approval requests</p>{approvals.length ? approvals.map((approval) => <div key={approval.id} className="rounded border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] p-2"><div className="flex items-center gap-1"><span className="font-mono text-[9px] text-white/75">{approval.actionId}</span><Badge className={`ml-auto border-0 px-1 py-0 text-[8px] ${stateTone[approval.status] ?? stateTone.interrupted}`}>{approval.status}</Badge></div>{approval.status === "pending" && <div className="mt-1.5 grid grid-cols-2 gap-1"><Button size="sm" onClick={() => void approve(approval)} disabled={busy} className="h-6 bg-[var(--noc-green)]/15 px-1 text-[9px] text-[var(--noc-green)] hover:bg-[var(--noc-green)]/25"><Check className="mr-1 h-3 w-3" />Start</Button><Button size="sm" variant="ghost" onClick={() => void reject(approval.id)} disabled={busy} className="h-6 px-1 text-[9px] text-[var(--noc-red)] hover:bg-[var(--noc-red)]/10">Reject</Button></div>}</div>) : <p className="text-[9px] text-white/40">No action is awaiting approval.</p>}<p className="flex gap-1.5 pt-1 text-[9px] leading-relaxed text-white/45"><CircleAlert className="mt-0.5 h-3 w-3 shrink-0 text-[var(--noc-amber)]" />A changed payload, expired request, or non-pending request is rejected server-side before a process can start.</p></div>
      <div className="min-w-0 rounded border border-[var(--noc-border-soft)] bg-[#0d1117]"><div className="flex overflow-x-auto border-b border-white/10">{runs.length ? runs.map((run) => <button key={run.id} onClick={() => setSelectedRun(run.id)} className={`shrink-0 border-r border-white/10 px-2 py-2 text-[9px] ${activeRun?.id === run.id ? "bg-white/[0.07] text-white" : "text-white/50"}`}>{run.label}</button>) : <span className="px-3 py-2 text-[9px] text-white/40">No action runs yet</span>}</div>{activeRun ? <><div className="flex items-center gap-2 border-b border-white/10 px-3 py-1.5"><Badge className={`border-0 px-1.5 py-0 text-[8px] ${stateTone[activeRun.state] ?? stateTone.interrupted}`}>{activeRun.state}</Badge><span className="min-w-0 flex-1 truncate font-mono text-[9px] text-white/65">{activeRun.commandSummary}</span>{activeRun.state === "running" && <Button size="sm" variant="ghost" onClick={() => void stop(activeRun.id)} disabled={busy} className="h-5 px-1.5 text-[9px] text-[var(--noc-red)]"><Square className="mr-1 h-2.5 w-2.5" />Stop</Button>}</div><pre className="noc-scroll h-64 overflow-auto p-3 font-mono text-[9px] leading-relaxed text-white/70">{activeRun.logTail || "Waiting for action output..."}</pre></> : <div className="grid h-64 place-items-center p-4 text-center text-[10px] text-white/40"><Play className="mb-1 h-4 w-4" />Request an approved action to create a durable run record.</div>}</div></div>}</section>;
}

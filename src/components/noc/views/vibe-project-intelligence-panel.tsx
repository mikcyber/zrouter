"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, CircleAlert, Cpu, RefreshCw, ShieldCheck, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

interface Profile { kind: string; confidence: number; metadata: Record<string, unknown> }
interface Toolchain { toolchain: string; status: string; version: string; details: string }
interface Action { id: string; label: string; risk: string; summary: string; commandSummary: string; requiresToolchain: string[] }
interface Intelligence { project: { id: string; name: string; workspaceRelativePath: string } | null; profiles: Profile[]; toolchains: Toolchain[]; actions: Action[] }

export function VibeProjectIntelligencePanel({ workspaceSelected }: { workspaceSelected: boolean }) {
  const { toast } = useToast();
  const [data, setData] = useState<Intelligence | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/gateway/vibe/projects", { cache: "no-store" });
      const payload = await response.json();
      if (!payload.ok) throw new Error(payload.error ?? "Project intelligence unavailable");
      setData(payload);
    } catch (error: any) {
      toast({ variant: "destructive", title: "Project intelligence unavailable", description: error.message });
    }
  }, [toast]);

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(initialRefresh);
  }, [refresh, workspaceSelected]);

  const runDoctor = async () => {
    if (!data?.project) return;
    const confirmed = window.confirm("Run SDK Doctor?\n\nThis checks version information for the required local SDK executables. It does not run project scripts, build code, or install packages.");
    if (!confirmed) return;
    setBusy(true);
    try {
      const response = await fetch("/api/gateway/vibe/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "refresh", projectId: data.project.id, confirmed: true }) });
      const payload = await response.json();
      if (!payload.ok) throw new Error(payload.error ?? "SDK Doctor failed");
      await refresh();
      toast({ title: "SDK Doctor refreshed", description: "Project fingerprints and host toolchain status were updated." });
    } catch (error: any) {
      toast({ variant: "destructive", title: "SDK Doctor failed", description: error.message });
    } finally { setBusy(false); }
  };

  return <section className="noc-panel overflow-hidden">
    <div className="flex flex-wrap items-center gap-2 border-b border-[var(--noc-border)] p-3">
      <Cpu className="h-4 w-4 text-[var(--noc-cyan)]" />
      <span className="text-[11px] font-bold uppercase tracking-wide text-white">Project Intelligence</span>
      <span className="text-[9px] text-[var(--muted-foreground)]">fingerprint · SDK Doctor · approved actions</span>
      <Button size="sm" variant="ghost" onClick={() => void refresh()} disabled={busy} className="ml-auto h-6 px-2 text-[10px] text-[var(--noc-cyan)] hover:text-white"><RefreshCw className="mr-1 h-3 w-3" />Refresh</Button>
    </div>
    {!workspaceSelected || !data?.project ? <div className="p-3 text-[10px] text-white/45">Select a local workspace to register its persistent project profile. Static fingerprints never execute project code.</div> : <div className="grid gap-3 p-3 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="space-y-2">
        <div className="rounded-md border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] p-2">
          <p className="text-[10px] font-semibold text-white">{data.project.name}</p>
          <p className="mt-0.5 break-all font-mono text-[9px] text-white/45">{data.project.workspaceRelativePath}</p>
        </div>
        <div className="rounded-md border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] p-2">
          <div className="mb-1 flex items-center gap-1.5"><Activity className="h-3 w-3 text-[var(--noc-violet)]" /><span className="text-[9px] font-semibold uppercase tracking-wide text-white/70">Detected platforms</span></div>
          {data.profiles.length ? <div className="flex flex-wrap gap-1">{data.profiles.map((profile) => <Badge key={profile.kind} className="border-0 bg-[var(--noc-violet)]/15 text-[9px] text-[var(--noc-violet)]">{profile.kind} · {profile.confidence}%</Badge>)}</div> : <p className="text-[9px] text-white/40">No supported platform manifest detected yet.</p>}
        </div>
        <div className="rounded-md border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] p-2">
          <div className="mb-1 flex items-center gap-1.5"><Wrench className="h-3 w-3 text-[var(--noc-amber)]" /><span className="text-[9px] font-semibold uppercase tracking-wide text-white/70">SDK Doctor</span><Button size="sm" variant="ghost" onClick={() => void runDoctor()} disabled={busy} className="ml-auto h-5 px-1.5 text-[9px] text-[var(--noc-amber)] hover:text-white">{busy ? "Checking…" : "Check host"}</Button></div>
          {data.toolchains.length ? <div className="space-y-1">{data.toolchains.map((toolchain) => <div key={toolchain.toolchain} title={toolchain.details} className="flex items-center gap-1.5 text-[9px]"><span className={`h-1.5 w-1.5 rounded-full ${toolchain.status === "ready" ? "bg-[var(--noc-green)]" : toolchain.status === "warning" ? "bg-[var(--noc-amber)]" : "bg-[var(--noc-red)]"}`} /><span className="font-mono text-white/70">{toolchain.toolchain}</span><span className="ml-auto max-w-[150px] truncate text-white/40">{toolchain.version || toolchain.status}</span></div>)}</div> : <p className="text-[9px] text-white/40">Use Check host after selecting the project.</p>}
        </div>
      </div>
      <div className="rounded-md border border-[var(--noc-border-soft)] bg-[var(--noc-panel-2)] p-2">
        <div className="mb-1.5 flex items-center gap-1.5"><ShieldCheck className="h-3 w-3 text-[var(--noc-green)]" /><span className="text-[9px] font-semibold uppercase tracking-wide text-white/70">Approved action catalog</span></div>
        <div className="space-y-1.5">{data.actions.map((action) => <div key={action.id} className="rounded border border-[var(--noc-border)] bg-[var(--noc-bg)] p-1.5"><div className="flex items-center gap-1"><span className="text-[10px] font-medium text-white/85">{action.label}</span><Badge className="ml-auto border-0 bg-white/5 px-1 py-0 text-[8px] text-white/55">{action.risk}</Badge></div><p className="mt-0.5 text-[9px] text-white/45">{action.summary}</p><p className="mt-1 font-mono text-[8px] text-[var(--noc-cyan)]">{action.commandSummary}</p></div>)}</div>
        <div className="mt-2 flex items-start gap-1.5 text-[9px] leading-relaxed text-white/45"><CircleAlert className="mt-0.5 h-3 w-3 shrink-0 text-[var(--noc-amber)]" />Actions are cataloged but not executable from this panel yet. A later Action Console will require a durable approval before it runs any workspace code.</div>
      </div>
    </div>}
  </section>;
}

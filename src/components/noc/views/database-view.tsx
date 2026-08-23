"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Database,
  Archive,
  ShieldCheck,
  Trash2,
  Loader2,
  HardDrive,
  Table2,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

/* ---------- types ---------- */
interface TableInfo {
  name: string;
  count: number;
}

interface DatabaseState {
  dbPath: string;
  sizeBytes: number;
  sizeHuman: string;
  lastModified: string | null;
  tables: TableInfo[];
}

/* ---------- helpers ---------- */
function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: "short",
      day: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function rowTone(name: string, count: number): string | undefined {
  if (name === "Request") {
    if (count > 10000) return "var(--noc-red)";
    if (count > 1000) return "var(--noc-amber)";
    return "var(--noc-cyan)";
  }
  return undefined;
}

/* ---------- stat card ---------- */
function StatCard({
  label,
  value,
  hint,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
  icon: typeof Database;
}) {
  return (
    <div className="noc-panel flex items-center justify-between gap-3 rounded-lg p-3.5">
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
          {label}
        </div>
        <div
          className="mt-1 truncate font-mono text-[16px] font-bold leading-none"
          style={{ color: tone ?? "rgba(255,255,255,0.92)" }}
          title={value}
        >
          {value}
        </div>
        {hint && <div className="mt-1 text-[10px] text-[var(--muted-foreground)]">{hint}</div>}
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

/* =================================================================
   Main view
   ================================================================= */
export function DatabaseView() {
  const { toast } = useToast();
  const [state, setState] = useState<DatabaseState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"vacuum" | "integrity" | "reseed" | null>(null);
  const [integrityOpen, setIntegrityOpen] = useState(false);
  const [integrityResult, setIntegrityResult] = useState<string | null>(null);

  const fetchDb = useCallback(async () => {
    try {
      const res = await fetch("/api/gateway/database", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load database stats");
      const data = (await res.json()) as DatabaseState;
      setState(data);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Failed to load",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const initialLoad = window.setTimeout(fetchDb, 0);
    return () => window.clearTimeout(initialLoad);
  }, [fetchDb]);

  const runAction = async (action: "vacuum" | "integrity" | "reseed") => {
    setBusy(action);
    try {
      const res = await fetch("/api/gateway/database", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        result?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? `${action} failed`);
      }
      if (action === "integrity") {
        setIntegrityResult(data.result ?? data.message ?? "OK");
        setIntegrityOpen(true);
      } else {
        toast({
          title:
            action === "vacuum" ? "VACUUM complete" : "Request logs cleared",
          description: data.message ?? "Database refreshed.",
        });
      }
      // refresh stats after any action
      await fetchDb();
    } catch (e) {
      toast({
        variant: "destructive",
        title: `${action} failed`,
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setBusy(null);
    }
  };

  const tables = state?.tables ?? [];
  const totalRows = tables.reduce((s, t) => s + t.count, 0);

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Database}
        title="Database"
        subtitle="Inspect and manage the local SQLite store"
        badge={{
          text: state ? state.sizeHuman : "…",
          tone: "cyan",
        }}
      />

      {/* stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="DB Path"
          value={state?.dbPath ?? "—"}
          hint="SQLite file location"
          icon={HardDrive}
        />
        <StatCard
          label="Size"
          value={state?.sizeHuman ?? "—"}
          hint={state ? `${state.sizeBytes.toLocaleString()} bytes` : undefined}
          icon={Database}
          tone="var(--noc-cyan)"
        />
        <StatCard
          label="Tables"
          value={`${state?.tables.length ?? 0}`}
          hint={`${totalRows.toLocaleString()} total rows`}
          icon={Table2}
          tone="var(--noc-violet)"
        />
        <StatCard
          label="Last Modified"
          value={state ? fmtDate(state.lastModified) : "—"}
          icon={Clock}
          tone="var(--noc-green)"
        />
      </div>

      {/* tables */}
      <div className="noc-panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Table2 className="h-3.5 w-3.5 text-[var(--noc-cyan)]" />
            <span className="text-[12px] font-semibold uppercase tracking-wide text-white">
              Tables
            </span>
          </div>
          <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
            {tables.length} tables · {totalRows.toLocaleString()} rows
          </span>
        </div>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-[var(--muted-foreground)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading table stats…
          </div>
        ) : (
          <div className="overflow-x-auto noc-scroll">
            <Table>
              <TableHeader>
                <TableRow className="border-[var(--noc-border)] hover:bg-transparent">
                  <TableHead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Table</TableHead>
                  <TableHead className="text-right text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Rows</TableHead>
                  <TableHead className="text-right text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tables.map((t) => {
                  const tone = rowTone(t.name, t.count);
                  const isRequest = t.name === "Request";
                  return (
                    <TableRow
                      key={t.name}
                      className="border-[var(--noc-border)] hover:bg-[var(--noc-panel-2)]/60"
                    >
                      <TableCell className="py-2.5">
                        <div className="flex items-center gap-2">
                          {isRequest && (
                            <span
                              className="noc-pulse h-1.5 w-1.5 rounded-full"
                              style={{
                                backgroundColor: "var(--noc-cyan)",
                                color: "var(--noc-cyan)",
                              }}
                            />
                          )}
                          <code className="font-mono text-[12px] font-semibold text-white">
                            {t.name}
                          </code>
                        </div>
                      </TableCell>
                      <TableCell className="py-2.5 text-right">
                        <span
                          className="font-mono text-[12px] font-bold"
                          style={{ color: tone ?? "rgba(255,255,255,0.85)" }}
                        >
                          {t.count.toLocaleString()}
                        </span>
                      </TableCell>
                      <TableCell className="py-2.5 text-right text-[10px] text-[var(--muted-foreground)]">
                        {isRequest
                          ? "grows fastest — clear periodically"
                          : t.name === "Setting"
                            ? "flat key/value store"
                            : t.name === "ApiKey"
                              ? "key hash only — raw never stored"
                              : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* maintenance */}
      <div className="noc-panel p-4">
        <div className="mb-3 flex items-center gap-2">
          <Archive className="h-3.5 w-3.5 text-[var(--noc-amber)]" />
          <span className="text-[12px] font-semibold uppercase tracking-wide text-white">
            Maintenance
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {/* vacuum */}
          <Button
            variant="outline"
            disabled={busy !== null}
            onClick={() => runAction("vacuum")}
            className="h-auto flex-col items-start gap-1.5 border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-3 text-left text-white/80 hover:border-[var(--noc-cyan)]/40 hover:bg-[var(--noc-cyan)]/[0.06] hover:text-[var(--noc-cyan)]"
          >
            <span className="flex w-full items-center justify-between">
              <Archive className="h-4 w-4 text-[var(--noc-cyan)]" />
              {busy === "vacuum" && <Loader2 className="h-3 w-3 animate-spin text-[var(--noc-cyan)]" />}
            </span>
            <span className="text-[12px] font-semibold text-white">Run VACUUM</span>
            <span className="text-[10px] leading-relaxed text-[var(--muted-foreground)]">
              Reclaim free space and defragment the SQLite file.
            </span>
          </Button>

          {/* integrity */}
          <Button
            variant="outline"
            disabled={busy !== null}
            onClick={() => runAction("integrity")}
            className="h-auto flex-col items-start gap-1.5 border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-3 text-left text-white/80 hover:border-[var(--noc-green)]/40 hover:bg-[var(--noc-green)]/[0.06] hover:text-[var(--noc-green)]"
          >
            <span className="flex w-full items-center justify-between">
              <ShieldCheck className="h-4 w-4 text-[var(--noc-green)]" />
              {busy === "integrity" && <Loader2 className="h-3 w-3 animate-spin text-[var(--noc-green)]" />}
            </span>
            <span className="text-[12px] font-semibold text-white">Integrity Check</span>
            <span className="text-[10px] leading-relaxed text-[var(--muted-foreground)]">
              Run PRAGMA integrity_check and report results.
            </span>
          </Button>

          {/* clear request logs */}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                disabled={busy !== null}
                className="h-auto flex-col items-start gap-1.5 border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-3 text-left text-white/80 hover:border-[var(--noc-red)]/40 hover:bg-[var(--noc-red)]/[0.06] hover:text-[var(--noc-red)]"
              >
                <span className="flex w-full items-center justify-between">
                  <Trash2 className="h-4 w-4 text-[var(--noc-red)]" />
                  {busy === "reseed" && <Loader2 className="h-3 w-3 animate-spin text-[var(--noc-red)]" />}
                </span>
                <span className="text-[12px] font-semibold text-white">Clear Request Logs</span>
                <span className="text-[10px] leading-relaxed text-[var(--muted-foreground)]">
                  Delete every row in the Request table. Cannot be undone.
                </span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] sm:max-w-[420px]">
              <AlertDialogHeader>
                <AlertDialogTitle className="text-[14px] font-bold text-white">
                  Clear all request logs?
                </AlertDialogTitle>
                <AlertDialogDescription className="text-[12px] text-[var(--muted-foreground)]">
                  Every row in the <span className="font-mono text-[var(--noc-cyan)]">Request</span>{" "}
                  table will be deleted. This resets your traffic history, cost analytics, and
                  security event log. Provider/account/model/profile data is preserved. This action
                  is irreversible.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-8 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] text-white/80 hover:bg-[var(--noc-panel-2)] hover:text-white">
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => runAction("reseed")}
                  className="h-8 gap-1.5 bg-[var(--noc-red)]/15 text-[11px] font-semibold text-[var(--noc-red)] hover:bg-[var(--noc-red)]/25 hover:text-[var(--noc-red)]"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear logs
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {/* integrity result dialog */}
      <Dialog open={integrityOpen} onOpenChange={setIntegrityOpen}>
        <DialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[14px] font-bold text-white">
              <CheckCircle2 className="h-4 w-4 text-[var(--noc-green)]" />
              Integrity Check Result
            </DialogTitle>
            <DialogDescription className="text-[12px] text-[var(--muted-foreground)]">
              Output of <span className="font-mono">PRAGMA integrity_check</span>.
            </DialogDescription>
          </DialogHeader>
          <pre className="max-h-64 overflow-auto noc-scroll rounded-md border border-[var(--noc-border)] bg-[var(--noc-bg)] p-3 font-mono text-[11px] leading-relaxed text-[var(--noc-green)]">
            {integrityResult ?? "OK"}
          </pre>
          <DialogFooter>
            <Button
              onClick={() => setIntegrityOpen(false)}
              className="h-8 gap-1.5 bg-[var(--noc-green)]/15 px-3 text-[11px] font-semibold text-[var(--noc-green)] hover:bg-[var(--noc-green)]/25 hover:text-[var(--noc-green)]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

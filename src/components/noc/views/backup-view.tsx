"use client";

import { useRef, useState } from "react";
import {
  Archive,
  Download,
  Upload,
  FileJson,
  Loader2,
  ShieldCheck,
  Info,
  CheckCircle2,
  AlertTriangle,
  FileUp,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

/* ---------- types ---------- */
interface SnapshotFile {
  version?: number;
  providers?: unknown[];
  accounts?: unknown[];
  models?: unknown[];
  profiles?: unknown[];
  settings?: unknown[];
  exportedAt?: string;
}

interface ImportResult {
  ok?: boolean;
  imported?: {
    providers: number;
    accounts: number;
    models: number;
    profiles: number;
    settings: number;
  };
  note?: string;
  error?: string;
}

/* ---------- small panel header ---------- */
function PanelHeader({
  icon: Icon,
  title,
  tone,
}: {
  icon: typeof Archive;
  title: string;
  tone: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="grid h-8 w-8 place-items-center rounded-md border"
        style={{
          borderColor: `color-mix(in oklch, ${tone} 30%, transparent)`,
          backgroundColor: `color-mix(in oklch, ${tone} 10%, transparent)`,
          color: tone,
        }}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="text-[13px] font-bold tracking-tight text-white">{title}</span>
    </div>
  );
}

/* =================================================================
   Main view
   ================================================================= */
export function BackupView() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [snapshot, setSnapshot] = useState<SnapshotFile | null>(null);
  const [snapshotName, setSnapshotName] = useState<string>("");
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      // fetch + blob so we can show toast on completion and handle errors gracefully
      const res = await fetch("/api/gateway/backup/export");
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      // try to honor the server-provided filename; fall back to a sensible default
      const cd = res.headers.get("content-disposition") ?? "";
      const m = cd.match(/filename="?([^"]+)"?/i);
      a.download = m?.[1] ?? `z.router-backup-${new Date().toISOString().slice(0, 19)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({
        title: "Snapshot downloaded",
        description: "JSON snapshot exported. Credentials were excluded.",
      });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Export failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setExporting(false);
    }
  };

  const handleFileSelect = async (file: File | null) => {
    if (!file) return;
    setParsing(true);
    setSnapshot(null);
    setSnapshotName(file.name);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("File is not a valid JSON object");
      }
      const snap = parsed as SnapshotFile;
      // basic shape validation
      const hasAny =
        Array.isArray(snap.providers) ||
        Array.isArray(snap.accounts) ||
        Array.isArray(snap.models) ||
        Array.isArray(snap.profiles) ||
        Array.isArray(snap.settings);
      if (!hasAny) {
        throw new Error("Snapshot does not contain any recognizable config arrays");
      }
      setSnapshot(snap);
      toast({
        title: "Snapshot loaded",
        description: `Ready to import ${file.name}.`,
      });
    } catch (e) {
      setSnapshot(null);
      toast({
        variant: "destructive",
        title: "Invalid snapshot file",
        description: e instanceof Error ? e.message : "Could not parse JSON",
      });
    } finally {
      setParsing(false);
    }
  };

  const handleImport = async () => {
    if (!snapshot) return;
    setImporting(true);
    try {
      const res = await fetch("/api/gateway/backup/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(snapshot),
      });
      const data = (await res.json()) as ImportResult;
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? "Import failed");
      }
      const imp = data.imported ?? {
        providers: 0,
        accounts: 0,
        models: 0,
        profiles: 0,
        settings: 0,
      };
      toast({
        title: "Snapshot imported",
        description: `${imp.providers} providers · ${imp.accounts} accounts · ${imp.models} models · ${imp.profiles} profiles · ${imp.settings} settings.`,
      });
      setSnapshot(null);
      setSnapshotName("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Import failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setImporting(false);
    }
  };

  const handleResetFile = () => {
    setSnapshot(null);
    setSnapshotName("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const counts = snapshot
    ? {
        providers: Array.isArray(snapshot.providers) ? snapshot.providers.length : 0,
        accounts: Array.isArray(snapshot.accounts) ? snapshot.accounts.length : 0,
        models: Array.isArray(snapshot.models) ? snapshot.models.length : 0,
        profiles: Array.isArray(snapshot.profiles) ? snapshot.profiles.length : 0,
        settings: Array.isArray(snapshot.settings) ? snapshot.settings.length : 0,
      }
    : null;

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Archive}
        title="Backup"
        subtitle="Export and restore your gateway configuration"
        badge={{ text: "MANUAL", tone: "amber" }}
      />

      <div className="grid gap-3 md:grid-cols-2">
        {/* ===== Export ===== */}
        <div className="noc-panel flex flex-col p-4">
          <PanelHeader icon={Download} title="Export Snapshot" tone="var(--noc-cyan)" />
          <p className="mt-3 text-[12px] leading-relaxed text-[var(--muted-foreground)]">
            Download a JSON snapshot of all providers, accounts, models, profiles, and settings.
            API keys are excluded for security — you&apos;ll re-enter credentials after import.
          </p>

          <div className="mt-3 space-y-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-3 text-[11px]">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--noc-green)]">
              <CheckCircle2 className="h-3 w-3" />
              Included
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono text-[var(--muted-foreground)]">
              <span>· providers</span>
              <span>· accounts (no keys)</span>
              <span>· models</span>
              <span>· profiles</span>
              <span>· settings</span>
              <span>· routing chains</span>
            </div>
          </div>

          <div className="mt-2 space-y-1.5 rounded-md border border-[var(--noc-red)]/30 bg-[var(--noc-red)]/[0.04] p-3 text-[11px]">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--noc-red)]">
              <AlertTriangle className="h-3 w-3" />
              Excluded
            </div>
            <div className="font-mono text-[var(--muted-foreground)]">
              · API key hashes (never exported)
              <br />· account credentials (apiKey blank on import)
            </div>
          </div>

          <div className="mt-auto pt-4">
            <Button
              onClick={handleExport}
              disabled={exporting}
              className="h-9 w-full gap-2 border border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/10 text-[12px] font-semibold text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/20 hover:text-[var(--noc-cyan)]"
              variant="outline"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {exporting ? "Generating…" : "Download Snapshot"}
            </Button>
          </div>
        </div>

        {/* ===== Import ===== */}
        <div className="noc-panel flex flex-col p-4">
          <PanelHeader icon={Upload} title="Import Snapshot" tone="var(--noc-amber)" />
          <p className="mt-3 text-[12px] leading-relaxed text-[var(--muted-foreground)]">
            Upload a previously exported JSON file. The gateway will upsert providers, accounts,
            models, profiles, and settings by name. Existing rows are updated; new ones are created.
          </p>

          {/* hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              void handleFileSelect(f);
            }}
          />

          {/* dropzone-style clickable area */}
          {!snapshot ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={parsing}
              className="mt-3 flex flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed border-[var(--noc-border)] bg-[var(--noc-panel-2)]/40 px-4 py-8 text-center transition-colors hover:border-[var(--noc-amber)]/40 hover:bg-[var(--noc-amber)]/[0.04] disabled:opacity-60"
            >
              {parsing ? (
                <Loader2 className="h-6 w-6 animate-spin text-[var(--noc-amber)]" />
              ) : (
                <FileUp className="h-6 w-6 text-[var(--muted-foreground)]" />
              )}
              <span className="text-[12px] font-semibold text-white/80">
                {parsing ? "Parsing…" : "Click to select a JSON file"}
              </span>
              <span className="text-[10px] text-[var(--muted-foreground)]">
                Files are read locally — nothing is uploaded until you confirm.
              </span>
            </button>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="flex items-center gap-2 rounded-md border border-[var(--noc-green)]/40 bg-[var(--noc-green)]/[0.06] p-2.5">
                <FileJson className="h-4 w-4 shrink-0 text-[var(--noc-green)]" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold text-white">{snapshotName}</div>
                  <div className="text-[10px] text-[var(--muted-foreground)]">
                    Snapshot ready for import
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleResetFile}
                  className="rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--muted-foreground)] hover:bg-white/5 hover:text-white"
                >
                  Change
                </button>
              </div>

              {counts && (
                <div className="grid grid-cols-5 gap-1.5">
                  {(
                    [
                      ["Providers", counts.providers, "var(--noc-cyan)"],
                      ["Accounts", counts.accounts, "var(--noc-violet)"],
                      ["Models", counts.models, "var(--noc-green)"],
                      ["Profiles", counts.profiles, "var(--noc-amber)"],
                      ["Settings", counts.settings, "var(--noc-cyan)"],
                    ] as const
                  ).map(([label, n, tone]) => (
                    <div
                      key={label}
                      className="rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-2 text-center"
                    >
                      <div
                        className="font-mono text-[16px] font-bold leading-none"
                        style={{ color: tone }}
                      >
                        {n}
                      </div>
                      <div className="mt-1 text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">
                        {label}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-md border border-[var(--noc-amber)]/30 bg-[var(--noc-amber)]/[0.04] p-2.5 text-[10px] leading-relaxed text-[var(--muted-foreground)]">
                <span className="font-semibold text-[var(--noc-amber)]">Note:</span> API keys are
                not imported. Each account will need credentials re-entered before it can route
                traffic.
              </div>

              <Button
                onClick={handleImport}
                disabled={importing}
                className="h-9 w-full gap-2 border border-[var(--noc-amber)]/40 bg-[var(--noc-amber)]/10 text-[12px] font-semibold text-[var(--noc-amber)] hover:bg-[var(--noc-amber)]/20 hover:text-[var(--noc-amber)]"
                variant="outline"
              >
                {importing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                {importing ? "Importing…" : "Import Snapshot"}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* ===== Backup history / roadmap info ===== */}
      <div className="noc-panel p-4">
        <PanelHeader icon={Info} title="Backup History" tone="var(--noc-violet)" />
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--noc-green)]">
              <ShieldCheck className="h-3 w-3" />
              Manual export
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
              Always available. Use the export panel above to download the current snapshot on demand.
            </p>
          </div>
          <div className="rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--noc-amber)]">
              <Archive className="h-3 w-3" />
              Scheduled snapshots
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
              Roadmap: daily / weekly auto-snapshots with N-generation retention. For now, run manual exports.
            </p>
          </div>
          <div className="rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--noc-cyan)]">
              <Info className="h-3 w-3" />
              Cloud sync
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
              Roadmap: end-to-end encrypted sync across machines. Local file remains the source of truth.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

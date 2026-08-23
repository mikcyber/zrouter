"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollText, Search, Trash2, Loader2, Radio, Inbox } from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { useToast } from "@/hooks/use-toast";

/* ---------- types ---------- */
type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";
type LogComponent =
  | "Router"
  | "TokenEngine"
  | "Provider"
  | "Cache"
  | "Auth"
  | "System";

interface LogEntry {
  id: number;
  time: string; // ISO
  level: LogLevel;
  component: LogComponent;
  message: string;
}

interface LogsResponse {
  entries: LogEntry[];
}

/* ---------- level meta ---------- */
const LEVEL_META: Record<LogLevel, { color: string; bg: string }> = {
  DEBUG: {
    color: "rgba(255,255,255,0.55)",
    bg: "color-mix(in oklch, rgba(255,255,255,0.55) 12%, transparent)",
  },
  INFO: {
    color: "var(--noc-cyan)",
    bg: "color-mix(in oklch, var(--noc-cyan) 14%, transparent)",
  },
  WARN: {
    color: "var(--noc-amber)",
    bg: "color-mix(in oklch, var(--noc-amber) 14%, transparent)",
  },
  ERROR: {
    color: "var(--noc-red)",
    bg: "color-mix(in oklch, var(--noc-red) 16%, transparent)",
  },
};

const LEVEL_FILTERS: { key: "all" | LogLevel; label: string; color?: string }[] = [
  { key: "all", label: "All" },
  { key: "DEBUG", label: "Debug", color: "rgba(255,255,255,0.55)" },
  { key: "INFO", label: "Info", color: "var(--noc-cyan)" },
  { key: "WARN", label: "Warn", color: "var(--noc-amber)" },
  { key: "ERROR", label: "Error", color: "var(--noc-red)" },
];

const COMPONENT_OPTIONS: { value: "all" | LogComponent; label: string }[] = [
  { value: "all", label: "All components" },
  { value: "Router", label: "Router" },
  { value: "Provider", label: "Provider" },
  { value: "Auth", label: "Auth" },
  { value: "Cache", label: "Cache" },
  { value: "TokenEngine", label: "TokenEngine" },
  { value: "System", label: "System" },
];

/* ---------- helpers ---------- */
function fmtTime(iso: string): string {
  try {
    const d = new Date(iso);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    const ms = String(d.getMilliseconds()).padStart(3, "0");
    return `${hh}:${mm}:${ss}.${ms}`;
  } catch {
    return "—";
  }
}

/* =================================================================
   Main view
   ================================================================= */
export function LogsView() {
  const { toast } = useToast();

  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [level, setLevel] = useState<"all" | LogLevel>("all");
  const [component, setComponent] = useState<"all" | LogComponent>("all");
  const [search, setSearch] = useState("");
  const [clearing, setClearing] = useState(false);

  // track which IDs we've already rendered, so new ones get the fade-up animation
  const seenIds = useRef<Set<number>>(new Set());
  const [newIds, setNewIds] = useState<Set<number>>(new Set());

  // debounce search
  const [searchInput, setSearchInput] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 220);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const fetchLogs = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        limit: "200",
        level,
        component,
        search,
      });
      const res = await fetch(`/api/gateway/logs?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to fetch logs");
      const data = (await res.json()) as LogsResponse;
      const list = data.entries ?? [];

      // determine which IDs are new since last fetch
      const newSet = new Set<number>();
      for (const e of list) {
        if (!seenIds.current.has(e.id)) newSet.add(e.id);
      }
      // merge into seen set
      for (const e of list) seenIds.current.add(e.id);

      setEntries(list);
      setNewIds(newSet);
    } catch {
      // silent on poll; first-load toast below
    } finally {
      setLoading(false);
    }
  }, [level, component, search]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      fetchLogs().catch(() => {
        toast({
          variant: "destructive",
          title: "Failed to load",
          description: "Could not fetch log stream.",
        });
      });
    }, 0);
    const t = window.setInterval(fetchLogs, 2000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(t);
    };
  }, [fetchLogs, toast]);

  const handleClear = async () => {
    setClearing(true);
    try {
      const res = await fetch("/api/gateway/logs", { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to clear logs");
      seenIds.current = new Set();
      setNewIds(new Set());
      setEntries([]);
      toast({ title: "Log buffer cleared" });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Clear failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={ScrollText}
        title="Logs"
        subtitle="Gateway runtime log stream"
        badge={{ text: "LIVE", tone: "red" }}
        actions={
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2 py-1 font-mono text-[10px] text-[var(--muted-foreground)]">
              <Radio className="h-3 w-3 text-[var(--noc-red)]" />
              {entries.length} {entries.length === 1 ? "entry" : "entries"}
            </span>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={clearing || entries.length === 0}
                  className="h-8 gap-1.5 border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2.5 text-[11px] font-semibold text-[var(--noc-red)]/85 hover:bg-[var(--noc-red)]/10 hover:text-[var(--noc-red)]"
                >
                  {clearing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  Clear
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] sm:max-w-[400px]">
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-[14px] font-bold text-white">
                    Clear log buffer?
                  </AlertDialogTitle>
                  <AlertDialogDescription className="text-[12px] text-[var(--muted-foreground)]">
                    All entries in the in-memory log buffer will be removed. Future events will continue to accumulate. Database request logs are not affected.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="h-8 border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] text-white/80 hover:bg-[var(--noc-panel-2)] hover:text-white">
                    Cancel
                  </AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleClear}
                    className="h-8 gap-1.5 bg-[var(--noc-red)]/15 text-[11px] font-semibold text-[var(--noc-red)] hover:bg-[var(--noc-red)]/25 hover:text-[var(--noc-red)]"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear logs
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        }
      />

      {/* filter bar */}
      <div className="noc-panel flex flex-wrap items-center gap-2 p-3">
        <div className="flex flex-wrap items-center gap-1">
          {LEVEL_FILTERS.map((f) => {
            const active = level === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setLevel(f.key)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? ""
                    : "border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[var(--muted-foreground)] hover:text-white/85"
                }`}
                style={
                  active && f.color
                    ? {
                        color: f.color,
                        borderColor: `color-mix(in oklch, ${f.color} 50%, transparent)`,
                        backgroundColor: `color-mix(in oklch, ${f.color} 14%, transparent)`,
                      }
                    : active
                      ? {
                          color: "var(--noc-cyan)",
                          borderColor: "color-mix(in oklch, var(--noc-cyan) 50%, transparent)",
                          backgroundColor: "color-mix(in oklch, var(--noc-cyan) 14%, transparent)",
                        }
                      : {}
                }
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="h-5 w-px bg-[var(--noc-border)]" />

        <Select
          value={component}
          onValueChange={(v) => setComponent(v as "all" | LogComponent)}
        >
          <SelectTrigger
            size="sm"
            className="h-8 w-[170px] border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[12px] text-white/85 hover:bg-[var(--noc-panel-2)]"
          >
            <SelectValue placeholder="All components" />
          </SelectTrigger>
          <SelectContent className="border-[var(--noc-border)] bg-[var(--noc-panel)] text-[12px] text-white/85">
            {COMPONENT_OPTIONS.map((o) => (
              <SelectItem
                key={o.value}
                value={o.value}
                className="focus:bg-[var(--noc-panel-2)] focus:text-[var(--noc-cyan)]"
              >
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted-foreground)]" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search message…"
            className="h-8 border-[var(--noc-border)] bg-[var(--noc-panel-2)] pl-8 font-mono text-[12px] text-white/85 placeholder:text-[var(--muted-foreground)]"
          />
        </div>
      </div>

      {/* log stream */}
      <div className="noc-panel overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-[var(--muted-foreground)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Streaming logs…
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full border border-[var(--noc-border)] bg-[var(--noc-panel-2)]">
              <Inbox className="h-5 w-5 text-[var(--muted-foreground)]" />
            </span>
            <div>
              <div className="text-[13px] font-semibold text-white/85">No log entries yet</div>
              <div className="mt-1 text-[11px] text-[var(--muted-foreground)]">
                Send a request through the gateway to see activity.
              </div>
            </div>
          </div>
        ) : (
          <div className="max-h-[600px] overflow-y-auto noc-scroll">
            {entries.map((e) => {
              const meta = LEVEL_META[e.level];
              const isNew = newIds.has(e.id);
              return (
                <div
                  key={e.id}
                  className={`flex items-start gap-2 border-b border-[var(--noc-border-soft)] px-3 py-1.5 font-mono text-[11px] leading-relaxed transition-colors hover:bg-[var(--noc-panel-2)]/60 ${
                    isNew ? "noc-fade-up" : ""
                  }`}
                >
                  <span className="shrink-0 text-[var(--muted-foreground)]">
                    {fmtTime(e.time)}
                  </span>
                  <span
                    className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
                    style={{ color: meta.color, backgroundColor: meta.bg }}
                  >
                    {e.level}
                  </span>
                  <span className="shrink-0 text-[var(--noc-cyan)]">[{e.component}]</span>
                  <span className="min-w-0 break-words" style={{ color: meta.color }}>
                    {e.message}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

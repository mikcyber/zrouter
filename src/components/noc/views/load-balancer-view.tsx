"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Scale,
  Loader2,
  Save,
  RotateCcw,
  CircleDot,
  Shuffle,
  Timer,
  Coins,
  Cpu,
  Gauge,
  BrainCircuit,
  Pin,
  Info,
} from "lucide-react";
import { ViewHeader } from "./view-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";

/* ---------- types ---------- */
interface Account {
  id: string;
  providerId: string;
  providerName: string;
  label: string;
  quotaLimit: number;
  enabled: boolean;
}
interface Provider {
  id: string;
  name: string;
  kind: string;
  enabled: boolean;
  accountCount: number;
  modelCount: number;
}

type AlgorithmId =
  | "round-robin"
  | "weighted-round-robin"
  | "least-latency"
  | "least-cost"
  | "least-token-usage"
  | "highest-remaining-quota"
  | "adaptive";

interface Algorithm {
  id: AlgorithmId;
  name: string;
  desc: string;
  icon: typeof Shuffle;
}

const ALGORITHMS: Algorithm[] = [
  { id: "round-robin", name: "Round Robin", desc: "Cycle through accounts evenly", icon: Shuffle },
  { id: "weighted-round-robin", name: "Weighted Round Robin", desc: "Cycle proportionally to weights", icon: Scale },
  { id: "least-latency", name: "Least Latency", desc: "Pick the fastest responding account", icon: Timer },
  { id: "least-cost", name: "Least Cost", desc: "Pick the cheapest available account", icon: Coins },
  { id: "least-token-usage", name: "Least Token Usage", desc: "Pick the least-used account this period", icon: Cpu },
  { id: "highest-remaining-quota", name: "Highest Quota", desc: "Pick the account with most quota left", icon: Gauge },
  { id: "adaptive", name: "Adaptive", desc: "Learn account performance & auto-tune", icon: BrainCircuit },
];

/* ---------- settings helpers ---------- */
const SETTING_ALG = "loadbalancer.algorithm";
const SETTING_STICKY = "loadbalancer.sticky";
const weightKey = (accountId: string) => `loadbalancer.weight.${accountId}`;
const stickyKey = (accountId: string) => `loadbalancer.sticky.${accountId}`;

function parseBool(v: string | undefined, def: boolean): boolean {
  if (v === undefined) return def;
  return v === "true";
}

/* =================================================================
   Algorithm card
   ================================================================= */
function AlgorithmCard({
  alg,
  selected,
  onSelect,
}: {
  alg: Algorithm;
  selected: boolean;
  onSelect: () => void;
}) {
  const Icon = alg.icon;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex h-full flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-all ${
        selected
          ? "border-[var(--noc-cyan)] bg-[var(--noc-cyan)]/[0.08] glow-cyan"
          : "border-[var(--noc-border)] bg-[var(--noc-panel-2)] hover:border-[var(--noc-cyan)]/40 hover:bg-[var(--noc-cyan)]/[0.04]"
      }`}
    >
      <div className="flex w-full items-center justify-between">
        <span
          className={`grid h-8 w-8 place-items-center rounded-md ${
            selected
              ? "bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)]"
              : "bg-[var(--noc-panel)] text-white/70"
          }`}
        >
          <Icon className="h-4 w-4" />
        </span>
        <span
          className={`grid h-4 w-4 place-items-center rounded-full border ${
            selected ? "border-[var(--noc-cyan)] bg-[var(--noc-cyan)]" : "border-[var(--noc-border)]"
          }`}
        >
          {selected && <CircleDot className="h-2 w-2 text-black" />}
        </span>
      </div>
      <div>
        <div className={`text-[12px] font-bold ${selected ? "text-white" : "text-white/85"}`}>
          {alg.name}
        </div>
        <div className="mt-0.5 text-[10px] leading-snug text-[var(--muted-foreground)]">
          {alg.desc}
        </div>
      </div>
    </button>
  );
}

/* =================================================================
   Account row with weight slider + sticky toggle
   ================================================================= */
function AccountRow({
  account,
  weight,
  sticky,
  onWeightChange,
  onStickyChange,
}: {
  account: Account;
  weight: number;
  sticky: boolean;
  onWeightChange: (v: number) => void;
  onStickyChange: (v: boolean) => void;
}) {
  return (
    <div className="rounded-lg border border-[var(--noc-border)] bg-[var(--noc-panel-2)] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-[12px] font-semibold text-white">{account.label}</span>
            <Badge
              variant="outline"
              className={`border-[var(--noc-border)] px-1.5 py-0 text-[9px] font-medium uppercase ${
                account.enabled
                  ? "bg-[var(--noc-green)]/10 text-[var(--noc-green)]"
                  : "bg-[var(--noc-red)]/10 text-[var(--noc-red)]"
              }`}
            >
              {account.enabled ? "ENABLED" : "DISABLED"}
            </Badge>
          </div>
          <div className="mt-0.5 text-[10px] text-[var(--muted-foreground)]">
            Quota limit:{" "}
            <span className="font-mono text-white/70">
              {account.quotaLimit === 0 ? "∞" : account.quotaLimit.toLocaleString("en-US")}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {/* sticky per-account */}
          <div className="flex items-center gap-1.5">
            <Pin className={`h-3 w-3 ${sticky ? "text-[var(--noc-cyan)]" : "text-[var(--muted-foreground)]"}`} />
            <Switch checked={sticky} onCheckedChange={onStickyChange} aria-label="Sticky session" />
          </div>
        </div>
      </div>

      {/* weight slider */}
      <div className="mt-3 flex items-center gap-3">
        <Label className="w-12 shrink-0 text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
          Weight
        </Label>
        <Slider
          value={[weight]}
          min={0}
          max={100}
          step={1}
          onValueChange={(v) => onWeightChange(v[0] ?? 0)}
          className="flex-1"
        />
        <span className="w-10 shrink-0 text-right font-mono text-[12px] font-bold text-[var(--noc-cyan)]">
          {weight}
        </span>
      </div>
    </div>
  );
}

/* =================================================================
   Main view
   ================================================================= */
export function LoadBalancerView() {
  const { toast } = useToast();

  const [settings, setSettings] = useState<Record<string, string>>({});
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // dirty settings queued for save
  const [dirty, setDirty] = useState<Record<string, string>>({});

  const algorithm = (settings[SETTING_ALG] as AlgorithmId | undefined) ?? "round-robin";
  const stickyGlobal = parseBool(settings[SETTING_STICKY], false);

  const accountsByProvider = useMemo(() => {
    const map = new Map<string, { provider: Provider | undefined; accounts: Account[] }>();
    for (const p of providers) {
      const accts = accounts.filter((a) => a.providerId === p.id);
      if (accts.length > 0) map.set(p.id, { provider: p, accounts: accts });
    }
    // orphan accounts (provider not in providers list)
    const orphans = accounts.filter((a) => !providers.some((p) => p.id === a.providerId));
    if (orphans.length > 0) {
      map.set("__orphan", { provider: undefined, accounts: orphans });
    }
    return Array.from(map.entries());
  }, [accounts, providers]);

  const fetchAll = useCallback(async () => {
    try {
      const [sRes, aRes, pRes] = await Promise.all([
        fetch("/api/gateway/settings", { cache: "no-store" }),
        fetch("/api/gateway/accounts", { cache: "no-store" }),
        fetch("/api/gateway/providers", { cache: "no-store" }),
      ]);
      const sData = (await sRes.json()) as Record<string, string>;
      const aData = (await aRes.json()) as Account[];
      const pData = (await pRes.json()) as Provider[];
      setSettings(sData);
      setAccounts(aData);
      setProviders(pData);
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
    const initialLoad = window.setTimeout(fetchAll, 0);
    return () => window.clearTimeout(initialLoad);
  }, [fetchAll]);

  /* ---------- algorithm change → immediate PATCH ---------- */
  const handleAlgorithmChange = useCallback(
    async (id: AlgorithmId) => {
      // optimistic
      setSettings((s) => ({ ...s, [SETTING_ALG]: id }));
      try {
        const res = await fetch("/api/gateway/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ [SETTING_ALG]: id }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error ?? "Save failed");
        }
        toast({
          title: "Algorithm updated",
          description: `Active strategy: ${ALGORITHMS.find((a) => a.id === id)?.name ?? id}`,
        });
      } catch (e) {
        toast({
          variant: "destructive",
          title: "Update failed",
          description: e instanceof Error ? e.message : "Unknown error",
        });
        // revert optimistic
        setSettings((s) => ({ ...s, [SETTING_ALG]: settings[SETTING_ALG] ?? "round-robin" }));
      }
    },
    [settings, toast],
  );

  /* ---------- queue weight/sticky per-account into dirty (saved on Save button) ---------- */
  const queueChange = useCallback((key: string, value: string) => {
    setSettings((s) => ({ ...s, [key]: value }));
    setDirty((d) => ({ ...d, [key]: value }));
  }, []);

  const handleWeight = (accountId: string, v: number) => {
    queueChange(weightKey(accountId), String(v));
  };
  const handleStickyAccount = (accountId: string, v: boolean) => {
    queueChange(stickyKey(accountId), String(v));
  };

  const handleStickyGlobal = (v: boolean) => {
    setSettings((s) => ({ ...s, [SETTING_STICKY]: String(v) }));
    setDirty((d) => ({ ...d, [SETTING_STICKY]: String(v) }));
  };

  /* ---------- Save all dirty settings ---------- */
  const handleSave = async () => {
    const keys = Object.keys(dirty);
    if (keys.length === 0) {
      toast({ title: "Nothing to save", description: "No changes pending." });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/gateway/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dirty),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? "Save failed");
      }
      const data = (await res.json()) as Record<string, string>;
      setSettings(data);
      setDirty({});
      toast({
        title: "Configuration saved",
        description: `${keys.length} setting${keys.length === 1 ? "" : "s"} updated.`,
      });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Save failed",
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    // reload from server
    setDirty({});
    fetchAll();
    toast({ title: "Reverted", description: "Reloaded configuration from server." });
  };

  const dirtyCount = Object.keys(dirty).length;
  const activeAlgorithm = ALGORITHMS.find((a) => a.id === algorithm);

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Scale}
        title="Load Balancer"
        subtitle="Multi-account traffic distribution algorithms"
        badge={{ text: "CONFIG", tone: "cyan" }}
        actions={
          <div className="flex items-center gap-2">
            {dirtyCount > 0 && (
              <span className="flex items-center gap-1.5 rounded border border-[var(--noc-amber)]/40 bg-[var(--noc-amber)]/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-[var(--noc-amber)]">
                <span className="noc-pulse h-1.5 w-1.5 rounded-full bg-[var(--noc-amber)]" />
                {dirtyCount} unsaved
              </span>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={handleReset}
              disabled={saving || loading}
              className="h-7 gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] font-medium text-white/80 hover:border-[var(--noc-cyan)]/30 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={saving || dirtyCount === 0}
              className="h-7 gap-1.5 rounded-md bg-[var(--noc-cyan)] text-[11px] font-semibold text-black hover:bg-[var(--noc-cyan)]/80"
            >
              {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
              Save Configuration
            </Button>
          </div>
        }
      />

      {loading ? (
        <div className="noc-panel grid place-items-center py-12 text-[12px] text-[var(--muted-foreground)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--noc-cyan)]" />
          <span className="mt-2">Loading configuration…</span>
        </div>
      ) : (
        <>
          {/* Algorithm selector */}
          <div className="noc-panel p-4">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-bold tracking-tight text-white">Distribution Algorithm</h3>
                <p className="text-[11px] text-[var(--muted-foreground)]">
                  Pick how the router selects an account per request. Currently:{" "}
                  <span className="font-mono text-[var(--noc-cyan)]">{activeAlgorithm?.name}</span>
                </p>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {ALGORITHMS.map((alg) => (
                <AlgorithmCard
                  key={alg.id}
                  alg={alg}
                  selected={algorithm === alg.id}
                  onSelect={() => handleAlgorithmChange(alg.id)}
                />
              ))}
              {/* 8th cell: info */}
              <div className="flex flex-col items-start gap-1.5 rounded-lg border border-dashed border-[var(--noc-border)] bg-[var(--noc-panel-2)]/[0.4] p-3">
                <span className="grid h-8 w-8 place-items-center rounded-md bg-[var(--noc-panel)] text-[var(--muted-foreground)]">
                  <Info className="h-4 w-4" />
                </span>
                <div className="text-[11px] font-semibold text-white/80">Tip</div>
                <div className="text-[10px] leading-snug text-[var(--muted-foreground)]">
                  Adaptive learns from observed latency &amp; error rates and overrides weights.
                </div>
              </div>
            </div>
          </div>

          {/* Account weights */}
          <div className="noc-panel p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-bold tracking-tight text-white">Account Weights</h3>
                <p className="text-[11px] text-[var(--muted-foreground)]">
                  Per-account weight (0–100) and sticky pin. Grouped by provider.
                </p>
              </div>
              <Badge variant="outline" className="border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[10px] text-white/70">
                {accounts.length} account{accounts.length === 1 ? "" : "s"} · {providers.length} provider
                {providers.length === 1 ? "" : "s"}
              </Badge>
            </div>

            {accountsByProvider.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--noc-border)] px-4 py-8 text-center text-[11px] text-[var(--muted-foreground)]">
                No accounts configured. Add one in{" "}
                <span className="font-mono text-[var(--noc-cyan)]">Providers</span> to enable load balancing.
              </div>
            ) : (
              <div className="space-y-4">
                {accountsByProvider.map(([pid, group]) => (
                  <div key={pid}>
                    <div className="mb-2 flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted-foreground)]">
                        {group.provider?.name ?? "Unknown provider"}
                      </span>
                      {group.provider && (
                        <Badge
                          variant="outline"
                          className={`border-[var(--noc-border)] px-1.5 py-0 text-[9px] font-medium uppercase ${
                            group.provider.enabled
                              ? "text-[var(--noc-green)]"
                              : "text-[var(--noc-red)]"
                          }`}
                        >
                          {group.provider.kind}
                        </Badge>
                      )}
                      <Separator className="flex-1 bg-[var(--noc-border)]" />
                      <span className="text-[10px] text-[var(--muted-foreground)]">
                        {group.accounts.length} account{group.accounts.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="grid gap-2 md:grid-cols-2">
                      {group.accounts.map((acct) => (
                        <AccountRow
                          key={acct.id}
                          account={acct}
                          weight={Number(settings[weightKey(acct.id)] ?? 50)}
                          sticky={parseBool(settings[stickyKey(acct.id)], false)}
                          onWeightChange={(v) => handleWeight(acct.id, v)}
                          onStickyChange={(v) => handleStickyAccount(acct.id, v)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sticky sessions */}
          <div className="noc-panel p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[var(--noc-cyan)]/30 bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]">
                  <Pin className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-[13px] font-bold tracking-tight text-white">Sticky Sessions</h3>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    Pin each client session to one account for context continuity.
                  </p>
                </div>
              </div>
              <Switch
                checked={stickyGlobal}
                onCheckedChange={handleStickyGlobal}
                aria-label="Toggle global sticky sessions"
              />
            </div>
            {stickyGlobal && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--noc-cyan)]/30 bg-[var(--noc-cyan)]/[0.06] px-3 py-2 text-[11px] text-[var(--noc-cyan)]">
                <CircleDot className="mt-0.5 h-3 w-3 shrink-0" />
                <span>
                  Client sessions are pinned to one account for context continuity. Use per-account sticky toggles above
                  to exclude specific accounts from session pinning.
                </span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

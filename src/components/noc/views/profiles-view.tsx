"use client";

import { useCallback, useEffect, useState } from "react";
import { Layers, ArrowRight, Plus, Check, Pencil, Star, Flag, Loader2 } from "lucide-react";
import { ViewHeader } from "./view-header";
import { useNoc, type PersistedProfile } from "@/lib/noc/store";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

const MODE_TONE: Record<string, { color: string; label: string }> = {
  quality: { color: "var(--noc-violet)", label: "QUALITY" },
  balanced: { color: "var(--noc-cyan)", label: "BALANCED" },
  cheap: { color: "var(--noc-green)", label: "CHEAP" },
  fast: { color: "var(--noc-amber)", label: "FAST" },
  privacy: { color: "var(--noc-cyan)", label: "PRIVACY" },
  unlimited: { color: "var(--noc-violet)", label: "UNLIMITED" },
};

function ProfileCard({ profile, onRefresh }: { profile: PersistedProfile; onRefresh: () => void }) {
  const activeProfile = useNoc((s) => s.activeProfile);
  const setProfile = useNoc((s) => s.setProfile);
  const setView = useNoc((s) => s.setView);
  const { toast } = useToast();
  const [activating, setActivating] = useState(false);

  const isActive = profile.active || activeProfile === profile.id;
  const tone = MODE_TONE[profile.mode] ?? { color: "var(--noc-cyan)", label: profile.mode.toUpperCase() };
  const chain = profile.chainModels.length > 0
    ? profile.chainModels
    : profile.chain.map((id) => ({ id, name: id, providerName: null }));

  const handleActivate = async () => {
    if (isActive || activating) return;
    setActivating(true);
    try {
      const res = await fetch(`/api/gateway/profiles/${profile.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: true }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to activate profile");
      setProfile(profile.id);
      onRefresh();
      toast({ title: "Profile activated", description: profile.name });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Activation failed",
        description: error instanceof Error ? error.message : "Unknown error",
      });
    } finally {
      setActivating(false);
    }
  };

  return (
    <div
      className={`noc-panel flex flex-col p-4 transition-colors ${
        isActive ? "glow-green border-[var(--noc-green)]/40" : "hover:border-[var(--noc-cyan)]/30"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[14px] font-bold tracking-tight text-white">{profile.name}</h3>
            <span
              className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
              style={{ backgroundColor: `color-mix(in oklch, ${tone.color} 14%, transparent)`, color: tone.color }}
            >
              {tone.label}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">{profile.description}</p>
        </div>
        {isActive && (
          <span className="flex shrink-0 items-center gap-1 rounded border border-[var(--noc-green)]/40 bg-[var(--noc-green)]/10 px-1.5 py-0.5 text-[9px] font-bold text-[var(--noc-green)]">
            <span className="noc-pulse h-1.5 w-1.5 rounded-full bg-[var(--noc-green)] text-[var(--noc-green)]" />
            ACTIVE
          </span>
        )}
      </div>

      <div className="mt-3">
        <div className="mb-1.5 text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Routing chain</div>
        <div className="flex flex-wrap items-center gap-1.5">
          {chain.length === 0 ? (
            <span className="text-[10px] italic text-[var(--muted-foreground)]">No models configured</span>
          ) : (
            chain.map((model, i) => {
              const isPrimary = i === 0;
              const isEmergency = i === chain.length - 1 && chain.length > 1;
              return (
                <div key={`${model.id}-${i}`} className="flex items-center gap-1.5">
                  {i > 0 && <ArrowRight className="h-3 w-3 text-[var(--muted-foreground)]" />}
                  <span
                    className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
                      isPrimary
                        ? "border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]"
                        : isEmergency
                          ? "border-[var(--noc-amber)]/40 bg-[var(--noc-amber)]/10 text-[var(--noc-amber)]"
                          : "border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-white/80"
                    }`}
                  >
                    {isPrimary ? <Star className="h-2.5 w-2.5 fill-current" /> : isEmergency ? <Flag className="h-2.5 w-2.5" /> : null}
                    {model.name || model.id}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--noc-border)] pt-3 text-center">
        <div>
          <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Models</div>
          <div className="mt-0.5 font-mono text-[12px] font-bold text-white">{chain.length}</div>
        </div>
        <div>
          <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Fallbacks</div>
          <div className="mt-0.5 font-mono text-[12px] font-bold text-white">{Math.max(0, chain.length - 1)}</div>
        </div>
        <div>
          <div className="text-[9px] uppercase tracking-wide text-[var(--muted-foreground)]">Mode</div>
          <div className="mt-0.5 font-mono text-[12px] font-bold" style={{ color: tone.color }}>{tone.label}</div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <Button
          size="sm"
          disabled={isActive || activating}
          onClick={handleActivate}
          className={`h-7 flex-1 gap-1.5 rounded-md text-[11px] font-semibold ${
            isActive
              ? "border border-[var(--noc-green)]/40 bg-[var(--noc-green)]/15 text-[var(--noc-green)]"
              : "bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/25"
          }`}
          variant="ghost"
        >
          {activating ? <Loader2 className="h-3 w-3 animate-spin" /> : isActive ? <Check className="h-3 w-3" /> : null}
          {activating ? "Activating…" : isActive ? "Activated" : "Activate"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setView("router-studio")}
          className="h-7 gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[11px] font-medium text-white/80 hover:border-[var(--noc-cyan)]/30 hover:text-white"
        >
          <Pencil className="h-3 w-3" />
          Visual edit
        </Button>
      </div>
    </div>
  );
}

export function ProfilesView() {
  const setView = useNoc((s) => s.setView);
  const profiles = useNoc((s) => s.profiles);
  const setProfiles = useNoc((s) => s.setProfiles);
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/gateway/profiles", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load profiles");
      setProfiles((await res.json()) as PersistedProfile[]);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Failed to load profiles",
        description: error instanceof Error ? error.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }, [setProfiles, toast]);

  useEffect(() => {
    if (profiles.length !== 0) return;
    const initialLoad = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(initialLoad);
  }, [profiles.length, refresh]);

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={Layers}
        title="Profiles"
        subtitle="Persisted routing presets — primary + fallback chains"
        badge={{ text: `${profiles.length} PROFILES`, tone: "cyan" }}
        actions={
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setView("combos")}
            className="h-7 gap-1.5 rounded-md border border-[var(--noc-cyan)]/30 bg-[var(--noc-cyan)]/10 text-[11px] font-semibold text-[var(--noc-cyan)] hover:bg-[var(--noc-cyan)]/20"
          >
            <Plus className="h-3.5 w-3.5" />
            New Profile
          </Button>
        }
      />

      <div className="noc-panel-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg px-3 py-2 text-[10px] text-[var(--muted-foreground)]">
        <span className="flex items-center gap-1.5"><Star className="h-2.5 w-2.5 text-[var(--noc-cyan)]" /> Primary model</span>
        <span className="flex items-center gap-1.5"><ArrowRight className="h-2.5 w-2.5" /> Failover arrow</span>
        <span className="flex items-center gap-1.5"><Flag className="h-2.5 w-2.5 text-[var(--noc-amber)]" /> Emergency fallback</span>
        <span className="ml-auto">Activation is persisted through the gateway API</span>
      </div>

      {loading && profiles.length === 0 ? (
        <div className="noc-panel grid place-items-center py-16 text-[12px] text-[var(--muted-foreground)]">
          <Loader2 className="mb-2 h-4 w-4 animate-spin" /> Loading persisted profiles…
        </div>
      ) : profiles.length === 0 ? (
        <div className="noc-panel grid place-items-center py-16 text-[12px] text-[var(--muted-foreground)]">
          No persisted profiles are configured.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {profiles.map((profile) => <ProfileCard key={profile.id} profile={profile} onRefresh={refresh} />)}
          <button
            onClick={() => setView("combos")}
            className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[var(--noc-border)] bg-transparent p-4 text-[var(--muted-foreground)] transition-colors hover:border-[var(--noc-cyan)]/40 hover:bg-[var(--noc-cyan)]/[0.03] hover:text-[var(--noc-cyan)]"
          >
            <span className="grid h-12 w-12 place-items-center rounded-full border border-[var(--noc-border)] bg-[var(--noc-panel-2)]"><Plus className="h-5 w-5" /></span>
            <span className="text-[12px] font-semibold">New Profile</span>
            <span className="text-[10px]">Open Combos to create a persisted chain</span>
          </button>
        </div>
      )}
    </div>
  );
}

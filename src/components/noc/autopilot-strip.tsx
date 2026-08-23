"use client";

import { useState } from "react";
import { useNoc } from "@/lib/noc/store";
import { Plane, Target, ArrowRight, Check } from "lucide-react";

const MODES = [
  { id: "quality", label: "Maximum Quality", icon: Target },
  { id: "balanced", label: "Balanced", icon: Target },
  { id: "cheap", label: "Cheapest", icon: Target },
  { id: "fast", label: "Fastest", icon: Target },
  { id: "privacy", label: "Privacy", icon: Target },
  { id: "unlimited", label: "Unlimited Coding", icon: Target },
] as const;

export function AutopilotStrip() {
  const { autopilot, activeProfile, setProfile, profiles } = useNoc();
  const [switching, setSwitching] = useState(false);
  const profile = profiles.find((p) => p.id === activeProfile);
  const chain = profile?.chainModels ?? [];

  const handleModeChange = async (mode: string) => {
    const target = profiles.find((item) => item.mode === mode);
    if (!target || target.id === activeProfile || switching) return;
    setSwitching(true);
    try {
      const response = await fetch(`/api/gateway/profiles/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: true }),
      });
      if (response.ok) setProfile(target.id);
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="noc-panel relative overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        {/* autopilot badge */}
        <div
          className={`flex items-center gap-2 rounded-md border px-3 py-2 ${
            autopilot
              ? "border-[var(--noc-cyan)]/50 bg-[var(--noc-cyan)]/10 glow-cyan"
              : "border-[var(--noc-border)] bg-[var(--noc-panel-2)]"
          }`}
        >
          <Plane className={`h-4 w-4 ${autopilot ? "text-[var(--noc-cyan)] -rotate-45" : "text-[var(--muted-foreground)]"}`} />
          <div className="leading-tight">
            <div className={`text-[10px] uppercase tracking-wide ${autopilot ? "text-[var(--noc-cyan)]" : "text-[var(--muted-foreground)]"}`}>
              Autopilot
            </div>
            <div className="text-[12px] font-bold text-white">{autopilot ? "ENGAGED" : "MANUAL"}</div>
          </div>
        </div>

        {/* active profile + chain */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">Active profile</span>
            <span className="rounded bg-[var(--noc-cyan)]/15 px-1.5 py-0.5 text-[10px] font-bold text-[var(--noc-cyan)]">
              {profile?.name?.toUpperCase() ?? "NO ACTIVE PROFILE"}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {chain.map((m, i) => (
              <div key={m.id} className="flex items-center gap-1.5">
                {i > 0 && <ArrowRight className="h-3 w-3 text-[var(--muted-foreground)]" />}
                <span
                  className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                    i === 0
                      ? "border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]"
                      : "border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-white/80"
                  }`}
                >
                  {i === 0 ? "★ " : i === chain.length - 1 ? "⚑ " : ""}
                  {m.name}
                </span>
                {i < chain.length - 1 && (
                  <span className="text-[9px] text-[var(--muted-foreground)]">failover</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* mode selector */}
        <div className="flex flex-wrap items-center gap-1">
          {MODES.map((m) => {
                  const isActive = profile?.mode === m.id;
            return (
              <button
                key={m.id}
                disabled={!autopilot || switching}
                onClick={() => void handleModeChange(m.id)}
                className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
                  isActive
                    ? "border-[var(--noc-cyan)]/50 bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)]"
                    : "border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[var(--muted-foreground)] hover:text-white disabled:opacity-40"
                }`}
              >
                {isActive && <Check className="h-2.5 w-2.5" />}
                {m.label}
              </button>
            );
          })}
        </div>
      </div>
      {!autopilot && (
        <div className="border-t border-[var(--noc-border)] bg-[var(--noc-amber)]/[0.05] px-4 py-1.5 text-[10px] text-[var(--noc-amber)]">
          Manual mode — router decisions are user-driven. Re-engage autopilot for automatic task-aware routing.
        </div>
      )}
    </div>
  );
}

"use client";

import { type LucideIcon, Sparkles, ArrowRight } from "lucide-react";
import { ViewHeader } from "./view-header";
import { ICONS } from "@/lib/noc/icons";
import { useNoc } from "@/lib/noc/store";

interface PlaceholderViewProps {
  iconKey: string;
  title: string;
  subtitle: string;
  description: string;
  capabilities: { label: string; desc: string }[];
  relatedViews?: { id: string; label: string }[];
}

export function PlaceholderView({
  iconKey,
  title,
  subtitle,
  description,
  capabilities,
  relatedViews = [],
}: PlaceholderViewProps) {
  const Icon = ICONS[iconKey] ?? ICONS.settings;
  const setView = useNoc((s) => s.setView);

  return (
    <div className="space-y-3">
      <ViewHeader icon={Icon} title={title} subtitle={subtitle} badge={{ text: "MODULE", tone: "cyan" }} />
      <div className="noc-panel noc-grid-bg relative overflow-hidden">
        <div className="relative p-6 sm:p-8">
          <div className="mx-auto max-w-2xl text-center">
            <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl border border-[var(--noc-cyan)]/30 bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)] glow-cyan">
              <Icon className="h-8 w-8" strokeWidth={1.8} />
            </div>
            <h2 className="text-[20px] font-bold tracking-tight text-white">{title}</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--muted-foreground)]">{description}</p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--noc-cyan)]/25 bg-[var(--noc-cyan)]/[0.06] px-3 py-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[var(--noc-cyan)]" />
              <span className="text-[11px] font-medium text-[var(--noc-cyan)]">
                Roadmap module — architecture ready, engine wiring in progress
              </span>
            </div>
          </div>

          {/* capability grid */}
          <div className="mx-auto mt-6 grid max-w-3xl gap-2 sm:grid-cols-2">
            {capabilities.map((c) => (
              <div key={c.label} className="noc-panel-2 rounded-lg p-3">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--noc-cyan)]" />
                  <span className="text-[12px] font-semibold text-white">{c.label}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted-foreground)]">{c.desc}</p>
              </div>
            ))}
          </div>

          {relatedViews.length > 0 && (
            <div className="mx-auto mt-6 max-w-2xl">
              <div className="mb-2 text-center text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
                Explore related live modules
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {relatedViews.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setView(r.id)}
                    className="group flex items-center gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3 py-1.5 text-[11px] font-medium text-white/80 transition-colors hover:border-[var(--noc-cyan)]/40 hover:text-[var(--noc-cyan)]"
                  >
                    {r.label}
                    <ArrowRight className="h-3 w-3 opacity-50 transition-transform group-hover:translate-x-0.5" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

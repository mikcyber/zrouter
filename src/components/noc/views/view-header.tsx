"use client";

import { type LucideIcon } from "lucide-react";

interface ViewHeaderProps {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  badge?: { text: string; tone?: "cyan" | "green" | "amber" | "red" | "violet" };
  actions?: React.ReactNode;
}

const toneCls: Record<string, string> = {
  cyan: "bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)]",
  green: "bg-[var(--noc-green)]/15 text-[var(--noc-green)]",
  amber: "bg-[var(--noc-amber)]/15 text-[var(--noc-amber)]",
  red: "bg-[var(--noc-red)]/15 text-[var(--noc-red)]",
  violet: "bg-[var(--noc-violet)]/15 text-[var(--noc-violet)]",
};

export function ViewHeader({ icon: Icon, title, subtitle, badge, actions }: ViewHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--noc-border)] pb-3">
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--noc-cyan)]/30 bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]">
          <Icon className="h-4.5 w-4.5" strokeWidth={2.1} />
        </span>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[16px] font-bold tracking-tight text-white">{title}</h1>
            {badge && (
              <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${toneCls[badge.tone ?? "cyan"]}`}>
                {badge.text}
              </span>
            )}
          </div>
          {subtitle && <p className="text-[11px] text-[var(--muted-foreground)]">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

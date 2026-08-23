"use client";

import { SIDEBAR_NAV } from "@/lib/noc/mock-data";
import { ICONS } from "@/lib/noc/icons";
import { useNoc } from "@/lib/noc/store";
import { ChevronRight, Radio, Zap } from "lucide-react";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
}

export function Sidebar({ collapsed, onNavigate }: SidebarProps) {
  const activeView = useNoc((s) => s.activeView);
  const setView = useNoc((s) => s.setView);
  const autopilot = useNoc((s) => s.autopilot);
  const online = useNoc((s) => s.online);

  const handleNav = (id: string) => {
    setView(id);
    onNavigate?.();
  };

  return (
    <aside
      className={`flex h-full flex-col border-r border-[var(--noc-border)] bg-[var(--noc-panel)] transition-[width] duration-300 ${
        collapsed ? "w-[68px]" : "w-[244px]"
      }`}
    >
      {/* Brand */}
      <div className="flex items-center gap-2.5 border-b border-[var(--noc-border)] px-4 py-4">
        <div className="relative grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--noc-cyan)]/40 bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]">
          <Zap className="h-4.5 w-4.5" strokeWidth={2.2} />
          {online && (
            <span className="noc-pulse absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[var(--noc-green)] text-[var(--noc-green)]" />
          )}
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[15px] font-bold tracking-tight text-white">
                Z<span className="text-[var(--noc-cyan)] text-glow-cyan">.</span>ROUTER
              </span>
            </div>
            <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
              AI Coding Gateway
            </div>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="noc-scroll flex-1 overflow-y-auto px-2.5 py-3">
        {SIDEBAR_NAV.map((group) => (
          <div key={group.group} className="mb-4">
            {!collapsed && (
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--muted-foreground)]/70">
                {group.group}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = ICONS[item.icon] ?? ICONS["layout-dashboard"];
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    title={collapsed ? item.label : undefined}
                    className={`group relative flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
                      isActive
                        ? "bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]"
                        : "text-[var(--muted-foreground)] hover:bg-white/[0.03] hover:text-white/90"
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-r bg-[var(--noc-cyan)] shadow-[0_0_8px_var(--noc-cyan)]" />
                    )}
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-[var(--noc-cyan)]" : ""}`} strokeWidth={2} />
                    {!collapsed && (
                      <>
                        <span className="flex-1 truncate">{item.label}</span>
                        {"badge" in item && item.badge ? (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                              item.badge === "LIVE"
                                ? "bg-[var(--noc-red)]/15 text-[var(--noc-red)]"
                                : "bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)]"
                            }`}
                          >
                            {item.badge}
                          </span>
                        ) : null}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer status */}
      <div className="border-t border-[var(--noc-border)] p-3">
        <div className={`flex items-center gap-2.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-2.5 py-2 ${collapsed ? "justify-center" : ""}`}>
          <Radio className={`h-4 w-4 ${autopilot ? "text-[var(--noc-cyan)]" : "text-[var(--muted-foreground)]"}`} />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-white/80">Autopilot</span>
                <span className={`text-[10px] font-bold ${autopilot ? "text-[var(--noc-cyan)]" : "text-[var(--muted-foreground)]"}`}>
                  {autopilot ? "ENGAGED" : "MANUAL"}
                </span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/5">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${autopilot ? "bg-[var(--noc-cyan)]" : "bg-[var(--muted-foreground)]/40"}`}
                  style={{ width: autopilot ? "100%" : "12%" }}
                />
              </div>
            </div>
          )}
        </div>
        {!collapsed && (
          <div className="mt-2 flex items-center justify-between px-1 text-[10px] text-[var(--muted-foreground)]/70">
            <span className="flex items-center gap-1">
              <ChevronRight className="h-3 w-3" />
              v2.4.0 · upstream synced
            </span>
            <span>localhost:20128</span>
          </div>
        )}
      </div>
    </aside>
  );
}

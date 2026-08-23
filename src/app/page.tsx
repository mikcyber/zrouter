"use client";

import { useState } from "react";
import { Sidebar } from "@/components/noc/sidebar";
import { Topbar } from "@/components/noc/topbar";
import { CommandPalette } from "@/components/noc/command-palette";
import { Footer } from "@/components/noc/footer";
import { UpdateNotice } from "@/components/noc/update-notice";
import { useNocEngine } from "@/hooks/use-noc-engine";
import { useNoc } from "@/lib/noc/store";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import { DashboardView } from "@/components/noc/views/dashboard-view";
import { LiveTrafficView } from "@/components/noc/views/live-traffic-view";
import { AINetworkView } from "@/components/noc/views/ai-network-view";
import { RouterStudioView } from "@/components/noc/views/router-studio-view";
import { ProviderCatalogView } from "@/components/noc/views/provider-catalog-view";
import { ModelsView } from "@/components/noc/views/models-view";
import { BenchmarkView } from "@/components/noc/views/benchmark-view";
import { ProfilesView } from "@/components/noc/views/profiles-view";
import { CostsView } from "@/components/noc/views/costs-view";
import { TracesView } from "@/components/noc/views/traces-view";
import { PromptInspectorView } from "@/components/noc/views/prompt-inspector-view";
import { SecurityView } from "@/components/noc/views/security-view";
import { DatabaseView } from "@/components/noc/views/database-view";
import { BackupView } from "@/components/noc/views/backup-view";
import { LogsView } from "@/components/noc/views/logs-view";
import { SettingsView } from "@/components/noc/views/settings-view";
import { RequestsView } from "@/components/noc/views/requests-view";
import { AnalyticsView } from "@/components/noc/views/analytics-view";
import { TokenSavingsView } from "@/components/noc/views/token-savings-view";
import { AccountsView } from "@/components/noc/views/accounts-view";
import { ClientsView } from "@/components/noc/views/clients-view";
import { LocalAIView } from "@/components/noc/views/local-ai-view";
import { ApiKeysView } from "@/components/noc/views/api-keys-view";
import { CombosView } from "@/components/noc/views/combos-view";
import { LoadBalancerView } from "@/components/noc/views/load-balancer-view";
import { PlaygroundView } from "@/components/noc/views/playground-view";
import { PlaceholderView } from "@/components/noc/views/placeholder-view";
import { ManualView } from "@/components/noc/views/manual-view";
import { VibeCodingView } from "@/components/noc/views/vibe-coding-view";
import { ToolsView } from "@/components/noc/views/tools-view";
import { ICONS } from "@/lib/noc/icons";

// Placeholder configs for not-yet-built views
const PLACEHOLDERS: Record<
  string,
  { iconKey: string; title: string; subtitle: string; description: string; capabilities: { label: string; desc: string }[]; relatedViews?: { id: string; label: string }[] }
> = {
  combos: {
    iconKey: "combine",
    title: "Custom Combos",
    subtitle: "Chain models into reusable combinations",
    description:
      "Define multi-model combinations like 'Claude for reasoning → Codex for implementation → DeepSeek for cheap refactors'. Combos let you express complex routing intent as a single named unit the router can pick.",
    capabilities: [
      { label: "Named combos", desc: "Bundle primary + fallback + post-processor into one selectable unit" },
      { label: "Task-attached", desc: "Attach a combo to a task type (coding, review, refactor)" },
      { label: "Reuse across profiles", desc: "One combo, many profiles — DRY routing definitions" },
      { label: "Quota-aware", desc: "Combo skips a step if its model is over quota threshold" },
    ],
    relatedViews: [{ id: "router-studio", label: "Router Studio" }, { id: "profiles", label: "Profiles" }],
  },
  "load-balancer": {
    iconKey: "scale",
    title: "Intelligent Load Balancer",
    subtitle: "Multi-account load balancing across providers",
    description:
      "Distribute traffic across multiple accounts per provider using algorithms like Round Robin, Weighted, Least Latency, Least Cost, Highest Remaining Quota, and Adaptive. The router picks the account — not just the provider.",
    capabilities: [
      { label: "7 algorithms", desc: "Round Robin, Weighted, Least Latency, Least Cost, Least Token, Highest Quota, Adaptive" },
      { label: "Per-account quota", desc: "Track usage per API key / OAuth account, route to the healthiest one" },
      { label: "Sticky sessions", desc: "Pin a client session to one account for context continuity" },
      { label: "Adaptive mode", desc: "Learns account performance and auto-adjusts weights over time" },
    ],
    relatedViews: [{ id: "providers", label: "Providers" }, { id: "accounts", label: "Accounts" }],
  },
  accounts: {
    iconKey: "users",
    title: "Accounts",
    subtitle: "Manage provider API keys and OAuth accounts",
    description:
      "Centralized vault for every Claude, OpenAI, Gemini, OpenRouter, DeepSeek, and self-hosted account. Track quota, rotate keys, and scope permissions per account.",
    capabilities: [
      { label: "Multi-account per provider", desc: "Add unlimited accounts; router balances across them" },
      { label: "Quota tracking", desc: "Live remaining quota % per account, refreshed from provider APIs" },
      { label: "Key rotation", desc: "Schedule rotation; old keys auto-revoke after grace period" },
      { label: "OAuth + API key", desc: "Supports both OAuth (Claude Code, Copilot) and raw API keys" },
    ],
    relatedViews: [{ id: "providers", label: "Providers" }, { id: "security", label: "Security" }],
  },
  "local-ai": {
    iconKey: "hard-drive",
    title: "Local AI Center",
    subtitle: "Self-hosted GPU / Ollama / vLLM management",
    description:
      "Monitor and route to local AI servers. Track GPU VRAM, tokens/sec, queue depth, and let the router pick local models when the GPU is idle — falling back to cloud when busy.",
    capabilities: [
      { label: "GPU monitoring", desc: "Live VRAM, temperature, utilization per local server" },
      { label: "Idle-aware routing", desc: "Use local model when GPU idle, cloud when busy" },
      { label: "Model registry", desc: "Discover installed Ollama / vLLM models automatically" },
      { label: "Privacy mode", desc: "Force local-only routing for sensitive projects" },
    ],
    relatedViews: [{ id: "providers", label: "Providers" }, { id: "benchmark", label: "Benchmark" }],
  },
  requests: {
    iconKey: "list",
    title: "Requests",
    subtitle: "Full request log with deep filtering",
    description:
      "Every request the gateway has routed, searchable and filterable by client, model, task, status, cost, and latency. Click any row to open the Prompt Inspector with full before/after token detail.",
    capabilities: [
      { label: "Advanced filters", desc: "Filter by client, model, task, status, cost range, latency range" },
      { label: "Full-text search", desc: "Search prompt content across all requests" },
      { label: "Export", desc: "Export filtered set as JSON / CSV for offline analysis" },
      { label: "Deep link", desc: "Every request has a stable URL for sharing and bookmarking" },
    ],
    relatedViews: [{ id: "traces", label: "Traces" }, { id: "prompt-inspector", label: "Prompt Inspector" }],
  },
  analytics: {
    iconKey: "bar-chart-3",
    title: "Analytics",
    subtitle: "Traffic, token, and performance trends",
    description:
      "Recharts-powered analytics over all gateway traffic: requests over time, token burn, latency distributions, task-type breakdowns, model usage share, and success-rate trends.",
    capabilities: [
      { label: "Time-series charts", desc: "Requests, tokens, cost, latency over selectable windows" },
      { label: "Model share", desc: "Which model handled what % of traffic — pie + stacked bar" },
      { label: "Task distribution", desc: "Coding vs architecture vs debug vs simple-question mix" },
      { label: "Anomaly markers", desc: "Highlight spikes in 429s, latency, or error rate" },
    ],
    relatedViews: [{ id: "costs", label: "Costs" }, { id: "live-traffic", label: "Live Traffic" }],
  },
  "token-savings": {
    iconKey: "coins",
    title: "Token Savings",
    subtitle: "RTK + Headroom compression analytics",
    description:
      "Deep view into how the token engine (RTK + Headroom) is compressing prompts before they reach providers. See before/after token counts, compression ratio, and cumulative tokens avoided.",
    capabilities: [
      { label: "RTK breakdown", desc: "Per-request tokens before vs after RTK compression" },
      { label: "Headroom stats", desc: "How often headroom logic trimmed context safely" },
      { label: "Cumulative saved", desc: "Total tokens avoided this day / week / month" },
      { label: "Per-model savings", desc: "Which models benefited most from compression" },
    ],
    relatedViews: [{ id: "costs", label: "Costs" }, { id: "prompt-inspector", label: "Prompt Inspector" }],
  },
  "api-keys": {
    iconKey: "key-round",
    title: "API Keys",
    subtitle: "Gateway client keys with scopes & limits",
    description:
      "Issue API keys for clients (Cursor, Claude Code, Codex, custom agents). Scope each key to allowed models, enforce daily cost caps, and restrict to allowed IP ranges.",
    capabilities: [
      { label: "Scoped keys", desc: "Per-key allowed models list (e.g. Claude ✓, GPT ✗)" },
      { label: "Cost caps", desc: "Daily $ limit per key; auto-block when exceeded" },
      { label: "IP allowlist", desc: "Restrict a key to a CIDR range (e.g. 192.168.1.0/24)" },
      { label: "Rotation", desc: "Rotate keys without downtime via dual-key grace period" },
    ],
    relatedViews: [{ id: "clients", label: "Clients" }, { id: "security", label: "Security" }],
  },
  clients: {
    iconKey: "monitor-smartphone",
    title: "Client Manager",
    subtitle: "Connected AI coding clients",
    description:
      "Each client (Cursor, Claude Code, Codex, Cline, Copilot, custom agent) is a first-class entity with its own traffic, cost, default profile, and connection status.",
    capabilities: [
      { label: "Per-client stats", desc: "Requests, tokens, cost, last-active per client" },
      { label: "Default profile", desc: "Assign a routing profile per client (Cursor → Coding Extreme)" },
      { label: "Connection state", desc: "Live connected / idle / disconnected indicator" },
      { label: "Per-client cost cap", desc: "独立 daily budget per client instance" },
    ],
    relatedViews: [{ id: "live-traffic", label: "Live Traffic" }, { id: "api-keys", label: "API Keys" }],
  },
  playground: {
    iconKey: "flask-conical",
    title: "Playground",
    subtitle: "Test prompts against any model instantly",
    description:
      "Send a prompt to any model (or combo) and inspect the routed response, latency, cost, and token usage — without wiring up a full client. Perfect for A/B testing models before committing to a profile.",
    capabilities: [
      { label: "Model picker", desc: "Target any single model, combo, or profile" },
      { label: "Live response", desc: "Streaming output with token-by-token render" },
      { label: "Side-by-side", desc: "Run same prompt against N models simultaneously" },
      { label: "Save as test", desc: "Promote a playground prompt into the Benchmark suite" },
    ],
    relatedViews: [{ id: "benchmark", label: "Benchmark" }, { id: "models", label: "Models" }],
  },
  security: {
    iconKey: "shield-check",
    title: "Security Center",
    subtitle: "Credential vault, audit log, rate limiting",
    description:
      "Central security posture: encrypted credential vault, secret masking in logs, audit trail of every config change, IP allowlists, rate limits, and key scopes.",
    capabilities: [
      { label: "Credential vault", desc: "AES-encrypted storage for all provider keys + OAuth tokens" },
      { label: "Secret masking", desc: "API keys auto-masked in logs and Prompt Inspector" },
      { label: "Audit log", desc: "Who changed what, when — immutable trail" },
      { label: "Anomaly alerts", desc: "Flag suspicious request patterns or exposed keys" },
    ],
    relatedViews: [{ id: "api-keys", label: "API Keys" }, { id: "accounts", label: "Accounts" }],
  },
  database: {
    iconKey: "database",
    title: "Database",
    subtitle: "SQLite local store management",
    description:
      "Inspect and manage the local SQLite database that stores requests, traces, accounts, profiles, and analytics. Vacuum, backup, and migrate without leaving the gateway.",
    capabilities: [
      { label: "Table browser", desc: "Browse requests, traces, accounts, profiles tables" },
      { label: "Vacuum & integrity", desc: "Run PRAGMA integrity_check and VACUUM from the UI" },
      { label: "Schema migrations", desc: "Apply pending Prisma migrations safely" },
      { label: "Storage stats", desc: "DB size, row counts, index health at a glance" },
    ],
    relatedViews: [{ id: "backup", label: "Backup" }, { id: "logs", label: "Logs" }],
  },
  backup: {
    iconKey: "archive",
    title: "Backup",
    subtitle: "Cloud sync & local snapshots",
    description:
      "Snapshot the full gateway config (accounts, profiles, combos, routing rules) to local file or cloud sync. Restore on any machine to replicate your routing setup.",
    capabilities: [
      { label: "Local snapshot", desc: "Export full config + DB to a single encrypted file" },
      { label: "Cloud sync", desc: "Optional end-to-end encrypted sync across machines" },
      { label: "Restore", desc: "Import a snapshot; conflicts resolved interactively" },
      { label: "Scheduled", desc: "Auto-snapshot daily / weekly; retain N generations" },
    ],
    relatedViews: [{ id: "database", label: "Database" }, { id: "settings", label: "Settings" }],
  },
  logs: {
    iconKey: "scroll-text",
    title: "Logs",
    subtitle: "Gateway runtime log stream",
    description:
      "Live tail of the gateway's own runtime log: router decisions, fallback events, circuit-breaker trips, provider errors, and cache hits/misses. Filter by level and component.",
    capabilities: [
      { label: "Live tail", desc: "Streaming log lines with color-coded levels" },
      { label: "Level filter", desc: "DEBUG / INFO / WARN / ERROR toggles" },
      { label: "Component filter", desc: "Filter by Router / TokenEngine / Provider / Cache" },
      { label: "Search", desc: "Full-text search across recent log buffer" },
    ],
    relatedViews: [{ id: "traces", label: "Traces" }, { id: "live-traffic", label: "Live Traffic" }],
  },
  settings: {
    iconKey: "settings",
    title: "Settings",
    subtitle: "Gateway configuration",
    description:
      "Global gateway settings: listen port, default profile, autopilot behavior, cache policies, circuit-breaker thresholds, upstream sync, and theme.",
    capabilities: [
      { label: "Listen config", desc: "Port, bind address, CORS, max concurrent requests" },
      { label: "Autopilot policy", desc: "Default mode, fallback depth, cost ceiling" },
      { label: "Cache policy", desc: "TTL, semantic similarity threshold, max entries" },
      { label: "Upstream sync", desc: "Auto-merge cadence from decolua/9router, conflict strategy" },
    ],
    relatedViews: [{ id: "security", label: "Security" }, { id: "backup", label: "Backup" }],
  },
};

function renderView(view: string) {
  switch (view) {
    case "dashboard":
      return <DashboardView />;
    case "live-traffic":
      return <LiveTrafficView />;
    case "ai-network":
      return <AINetworkView />;
    case "router-studio":
      return <RouterStudioView />;
    case "providers":
      return <ProviderCatalogView />;
    case "models":
      return <ModelsView />;
    case "benchmark":
      return <BenchmarkView />;
    case "profiles":
      return <ProfilesView />;
    case "costs":
      return <CostsView />;
    case "traces":
      return <TracesView />;
    case "prompt-inspector":
      return <PromptInspectorView />;
    case "security":
      return <SecurityView />;
    case "database":
      return <DatabaseView />;
    case "backup":
      return <BackupView />;
    case "logs":
      return <LogsView />;
    case "settings":
      return <SettingsView />;
    case "requests":
      return <RequestsView />;
    case "analytics":
      return <AnalyticsView />;
    case "token-savings":
      return <TokenSavingsView />;
    case "accounts":
      return <AccountsView />;
    case "clients":
      return <ClientsView />;
    case "local-ai":
      return <LocalAIView />;
    case "api-keys":
      return <ApiKeysView />;
    case "combos":
      return <CombosView />;
    case "load-balancer":
      return <LoadBalancerView />;
    case "playground":
      return <PlaygroundView />;
    case "manual":
      return <ManualView />;
    case "vibe-coding":
      return <VibeCodingView />;
    case "tools":
      return <ToolsView />;
    default: {
      const p = PLACEHOLDERS[view];
      if (!p) {
        return (
          <PlaceholderView
            iconKey="settings"
            title={view}
            subtitle="Module"
            description="This module is on the roadmap."
            capabilities={[]}
          />
        );
      }
      return <PlaceholderView {...p} />;
    }
  }
}

export default function Home() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const activeView = useNoc((s) => s.activeView);
  useNocEngine();

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--noc-bg)] text-foreground">
      <div className="flex min-h-0 flex-1">
        {/* Desktop sidebar */}
        <div className="hidden lg:flex">
          <Sidebar collapsed={collapsed} onToggleCollapse={() => setCollapsed((c) => !c)} />
        </div>

        {/* Mobile sidebar (overlay) */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-[260px] border-[var(--noc-border)] bg-[var(--noc-panel)] p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Navigation</SheetTitle>
            </SheetHeader>
            <Sidebar collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((c) => !c)}
            onMobileOpen={() => setMobileOpen(true)}
          />

          <main className="noc-scroll min-h-0 flex-1 overflow-y-auto" key={activeView}>
            <div className="mx-auto max-w-[1600px] space-y-3 p-3 sm:p-4 noc-fade-up">
              <UpdateNotice />
              {renderView(activeView)}
            </div>
          </main>

          <Footer />
        </div>
      </div>

      <CommandPalette />
    </div>
  );
}

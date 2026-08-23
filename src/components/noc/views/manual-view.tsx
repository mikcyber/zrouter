"use client";

import { useState } from "react";
import { BookOpen, ChevronRight, Zap, ExternalLink, Copy, Check } from "lucide-react";
import { ViewHeader } from "./view-header";
import { useNoc } from "@/lib/noc/store";
import { Badge } from "@/components/ui/badge";

interface ManualSection {
  id: string;
  group: string;
  title: string;
  icon: string;
  description: string;
  howTo: string[];
  tips?: string[];
  curl?: string;
}

const SECTIONS: ManualSection[] = [
  // ---------- Getting Started ----------
  {
    id: "getting-started",
    group: "Getting Started",
    title: "Quick Start",
    icon: "zap",
    description: "Get Z.ROUTER running in under 5 minutes. The built-in ZAI provider works with zero configuration — no API key needed.",
    howTo: [
      "Clone the repo and run `bun install`",
      "Run `bun run db:push` to create the SQLite database",
      "Run `bun run dev` to start the gateway on port 20128",
      "Open http://localhost:20128 in your browser — the dashboard loads immediately",
      "The built-in ZAI provider (zai-glm-4.6) is pre-configured and active — send a test request via Playground or curl",
    ],
    tips: [
      "No external API key is required for the built-in provider",
      "To use Claude/GPT/Gemini, add a provider + account in the Providers or Accounts page",
      "Change the port with the PORT environment variable",
    ],
    curl: "# Test the gateway (OpenAI format)\ncurl http://localhost:20128/api/v1/chat/completions \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"model\":\"zai-glm-4.6\",\"messages\":[{\"role\":\"user\",\"content\":\"Hello!\"}]}'",
  },
  {
    id: "connect-clients",
    group: "Getting Started",
    title: "Connecting AI Clients",
    icon: "cursor",
    description: "Point your AI coding tools at the gateway. Both OpenAI and Anthropic request formats are supported.",
    howTo: [
      "Cursor: Settings → Models → Override OpenAI base URL → http://localhost:20128/api/v1",
      "Claude Code: set ANTHROPIC_BASE_URL=http://localhost:20128/api/v1 and ANTHROPIC_API_KEY=any-string",
      "Cline / Continue / any OpenAI-SDK client: base URL http://localhost:20128/api/v1, API key any-string",
      "API key can be any placeholder string in local mode. Generate a real key in API Keys for production use.",
    ],
    tips: [
      "The gateway auto-translates between OpenAI and Anthropic formats — clients can use either",
      "If you created API keys in the dashboard, clients must send the real key (placeholders are rejected once keys exist)",
    ],
  },

  // ---------- Overview ----------
  {
    id: "dashboard",
    group: "Overview",
    title: "Dashboard",
    icon: "layout-dashboard",
    description: "The NOC control center — a live overview of all gateway activity, routing, providers, and cost.",
    howTo: [
      "The top status bar shows gateway online status, RPM, active profile, autopilot toggle, and clock",
      "The stat cards show Requests, Tokens, Saved %, Cost, and Success rate; API-backed values are live, while uninstrumented values display as unavailable",
      "The routing map uses live client and model collections loaded from the gateway APIs; an empty state is shown until those APIs respond",
      "Click any model node in the map to inspect it",
      "Provider Health, Model Health, Live Traffic, and the routing map poll gateway data; cost baseline and compression savings remain explicitly unavailable until instrumented",
    ],
    tips: ["Requests, tokens, cost, success, and cache-hit data come from SQLite; saved-percentage and historical trend values are not yet recorded"],
  },
  {
    id: "live-traffic",
    group: "Overview",
    title: "Live Traffic",
    icon: "activity",
    description: "Real-time stream of every request flowing through the gateway, with status filters and client breakdown.",
    howTo: [
      "Filter by status: All / OK / Fallback / Cached / Error",
      "Each row shows time, client, task, model, latency, tokens, cost, and status",
      "Fallback and cached requests show a note explaining why (e.g. 'Claude quota > 90%')",
      "The right rail shows RPM sparkline, status distribution, and top clients",
    ],
  },
  {
    id: "ai-network",
    group: "Overview",
    title: "AI Network",
    icon: "share-2",
    description: "Live topology of clients, the router hub, and available models loaded from the gateway APIs.",
    howTo: [
      "The routing map shows the full network: clients → AI Router → models",
      "Click a model node to select it — the active route glows cyan",
      "The right rail lists connected clients and active models with health indicators",
    ],
  },

  // ---------- Routing ----------
  {
    id: "router-studio",
    group: "Routing",
    title: "Router Studio",
    icon: "workflow",
    description: "Visual drag-and-drop routing designer. Build your AI routing network with source nodes, task classifiers, conditions, and model outputs.",
    howTo: [
      "Drag nodes from the left palette onto the canvas",
      "Connect nodes by dragging from a source handle to a target handle",
      "Node types: Source (client input), Task (classifier), Condition (branching logic), Model (output)",
      "The pre-populated sample flow shows Cursor/Claude Code → Task Classifier → conditions → models",
      "Save Flow currently updates local visual state only; it does not persist the graph to the database. Reset restores the sample flow",
      "Routing Rules below the canvas show the compiled logic from your flow",
    ],
    tips: ["This is a visual prototype; the actual routing engine uses the persisted active Profile's chain, not this canvas"],
  },
  {
    id: "profiles",
    group: "Routing",
    title: "Profiles",
    icon: "layers",
    description: "Named routing presets — each profile defines a primary model and a fallback chain. Activate one at a time.",
    howTo: [
      "View all profiles as cards with their routing chain visualized (★ primary → fallbacks → ⚑ emergency)",
      "Profiles are loaded from the database and Activate persists the selected profile through the gateway API",
      "Click Edit to open Router Studio",
      "Create new profiles via the Combos page or API",
    ],
    tips: ["Only the active profile persisted through the gateway API is authoritative for incoming requests"],
  },
  {
    id: "models",
    group: "Routing",
    title: "Models",
    icon: "cpu",
    description: "Live model comparison using database model definitions and observed request health; provider capability metadata may be unavailable.",
    howTo: [
      "Sort by Score, Latency, Cost, or Quota using the sort buttons",
      "Click any model row to see its detail panel with observed latency, quota, cost, and provider metadata",
      "Disabled models are greyed out; manage model definitions and enablement through the Providers or API-backed model controls",
      "Open Profiles to choose a persisted routing profile; selecting a model here does not change routing",
    ],
  },
  {
    id: "combos",
    group: "Routing",
    title: "Custom Combos",
    icon: "combine",
    description: "Chain multiple models into reusable multi-step combinations. A combo is a profile focused on the model sequence.",
    howTo: [
      "View existing combos as cards with their chain visualized",
      "Click New Combo to open the chain builder — add steps (models) in order, remove steps, reorder",
      "The first model is the primary (★), subsequent models are fallbacks",
      "Activate a combo to make it the active routing profile",
    ],
    tips: ["Combos and Profiles share the same underlying data — a combo is just a profile presented as a chain"],
  },
  {
    id: "load-balancer",
    group: "Routing",
    title: "Load Balancer",
    icon: "scale",
    description: "Configure the multi-account traffic distribution algorithm and per-account weights.",
    howTo: [
      "Select an algorithm: Round Robin, Weighted, Least Latency, Least Cost, Least Token, Highest Quota, or Adaptive",
      "Set per-account weights using the sliders (0-100) under each provider",
      "Toggle Sticky Sessions to pin client sessions to one account for context continuity",
      "Click Save Configuration to persist all changes",
    ],
    tips: ["Adaptive mode learns account performance over time and auto-adjusts weights"],
  },

  // ---------- AI ----------
  {
    id: "providers",
    group: "AI",
    title: "Providers",
    icon: "server",
    description: "Health monitoring and management for every AI provider (ZAI, OpenAI, Anthropic, OpenRouter, DeepSeek, Ollama, etc.).",
    howTo: [
      "View provider cards with health status, circuit breaker state, latency, success rate, and quota",
      "Use Test Connection to verify a provider is reachable",
      "Circuit breaker controls: Close / Half-Open / Open — manually override the automatic breaker",
      "Click Manage Accounts to jump to the Accounts page",
    ],
    tips: [
      "The circuit breaker auto-opens after 3 consecutive failures and auto-recovers after 60 seconds",
      "OpenRouter and other aggregators use kind 'openai-compatible' with their base URL",
    ],
  },
  {
    id: "accounts",
    group: "AI",
    title: "Accounts",
    icon: "users",
    description: "Manage provider API keys and OAuth accounts. Add multiple accounts per provider for load balancing.",
    howTo: [
      "Click Add Account to create a new credential for a provider",
      "Select the provider, enter a label (e.g. 'Work OpenAI'), paste the API key, set a quota limit ($/month, 0 = unlimited)",
      "Toggle enabled/disabled per account",
      "Edit or delete accounts — API keys are never displayed after creation (security)",
    ],
    tips: [
      "Add multiple accounts per provider to enable load balancing across them",
      "The quota limit is a soft cap — the router prefers accounts with remaining quota",
      "For Ollama (local), use any string as the API key",
    ],
  },
  {
    id: "local-ai",
    group: "AI",
    title: "Local AI",
    icon: "hard-drive",
    description: "Self-hosted GPU servers — Ollama, vLLM, LM Studio, and any OpenAI-compatible local server.",
    howTo: [
      "Click Add Local Server — enter a name, select kind (openai-compatible for Ollama/vLLM), enter the base URL (e.g. http://localhost:11434/v1 for Ollama)",
      "Add an account (any string key works for Ollama)",
      "Add models (e.g. qwen3-coder, llama3, deepseek-coder) — local models are free ($0 cost)",
      "Use Test Connection to verify the server is reachable and list available models",
    ],
    tips: [
      "Ollama default URL: http://localhost:11434/v1",
      "Local models have $0 cost — the router can prefer them for privacy mode or cost savings",
      "Enable Privacy Mode profile to route exclusively to local models",
    ],
  },
  {
    id: "benchmark",
    group: "AI",
    title: "Benchmark Lab",
    icon: "gauge",
    description: "Run the same prompt against multiple models simultaneously and compare quality, latency, tokens, and cost.",
    howTo: [
      "Enter a test prompt in the text area (or use the default)",
      "Select which models to benchmark (toggle the model chips)",
      "Click Run Benchmark — each model processes the prompt (loading spinners show progress)",
      "Results table shows Quality, Latency, Tokens, Cost, and overall Score per model",
      "The winner is highlighted with a crown — Set as Default currently only navigates to Profiles and does not persist a change",
      "The Cumulative Leaderboard is a static demo ranking and is not persisted to the database",
    ],
    tips: ["Scores are computed from quality (50%), latency (25%), and cost (25%)"],
  },

  // ---------- Observability ----------
  {
    id: "requests",
    group: "Observability",
    title: "Requests",
    icon: "list",
    description: "Full request log with deep filtering, search, and CSV export. Every request the gateway has routed is here.",
    howTo: [
      "Filter by status (All/OK/Fallback/Cached/Error), client, model, or task type",
      "Search the note field for keywords (e.g. 'quota', '429')",
      "Click Load More to fetch older requests (50 at a time, up to 100)",
      "Click Export CSV to download the current filtered set",
      "Click any row to navigate to Prompt Inspector",
    ],
  },
  {
    id: "traces",
    group: "Observability",
    title: "Traces",
    icon: "route",
    description: "Distributed tracing — see exactly why a request landed on a specific model, phase by phase.",
    howTo: [
      "Select a request from the left rail (recent traffic)",
      "The timeline shows each phase: Client Request → Token Saver → Task Classification → Routing Decision → Provider Request → Response → Translation → Client Response",
      "Each phase shows the time offset and duration",
      "If a fallback occurred, the failure cascade is shown (e.g. Claude ↓ 429 → Gemini ↓ timeout → Codex ↓ success)",
      "The span waterfall visualizes phase durations as horizontal bars",
    ],
  },
  {
    id: "analytics",
    group: "Observability",
    title: "Analytics",
    icon: "bar-chart-3",
    description: "Traffic, token, and performance trends over time. Powered by Recharts with a dark NOC theme.",
    howTo: [
      "Select a time range: 6h, 24h, or 7d",
      "5 stat cards show totals: Requests, Tokens, Cost, Avg Latency, Error Rate",
      "Charts: Requests over time (area), Tokens over time (bar), Model Share (pie), Task Distribution (horizontal bar), Status Distribution (bar)",
      "Charts auto-refresh every 10 seconds",
    ],
  },
  {
    id: "costs",
    group: "Observability",
    title: "Costs",
    icon: "dollar-sign",
    description: "FinOps interface; current charts, recommendations, and baseline projections use fixture data and must not be treated as billing truth.",
    howTo: [
      "The hero panel shows Without Router (projected) vs Actual vs Saved, with a progress bar",
      "Area chart shows daily cost over 24 hours (actual vs without-router projection)",
      "Bar chart shows cost breakdown by model",
      "Cost recommendations are currently illustrative fixture content; they are not generated from authoritative billing or routing analysis",
    ],
  },
  {
    id: "token-savings",
    group: "Observability",
    title: "Token Savings",
    icon: "coins",
    description: "Estimated RTK and Headroom compression analytics; the current implementation reconstructs savings from a fixed ratio because before/after prompt snapshots are not stored.",
    howTo: [
      "Hero panel: Original Input Tokens (before compression) vs Actual Input Tokens (after) vs Saved Tokens",
      "The compression ratio is currently an estimate based on a fixed ratio, not a persisted before/after measurement",
      "Area chart shows tokens saved over the last 24 hours",
      "Bar chart shows savings breakdown by model",
      "Estimated cost saved uses a blended assumption and must not be used as provider billing; authoritative compression and pricing instrumentation is still required",
    ],
    tips: ["RTK compresses prompts by removing redundant context, deduplicating tool definitions, and trimming system prompts"],
  },

  // ---------- Developer ----------
  {
    id: "api-keys",
    group: "Developer",
    title: "API Keys",
    icon: "key-round",
    description: "Issue and manage gateway client keys. Each key can be scoped to specific models, cost-capped, and IP-restricted.",
    howTo: [
      "Click Generate New Key",
      "Enter a label (e.g. 'Cursor-PC'), set allowed models (* for all, or comma-separated), daily cost cap ($, 0 = no cap), and IP allowlist (CIDR, empty = any)",
      "The raw key is shown ONCE — copy it immediately and store securely (it cannot be retrieved later)",
      "Toggle keys enabled/disabled, or delete them",
      "Keys are hashed (SHA-256) in the database — the raw key is never stored",
    ],
    tips: [
      "In local mode (no keys created), any placeholder string works as the API key",
      "Once you create keys, clients must send a real key — placeholders are rejected",
    ],
  },
  {
    id: "clients",
    group: "Developer",
    title: "Clients",
    icon: "monitor-smartphone",
    description: "Connected AI coding clients — Cursor, Claude Code, Codex, Cline, Copilot, and custom agents.",
    howTo: [
      "View client cards with per-client stats: requests, tokens, cost, avg latency, success rate",
      "Status dot shows connected (active <60s, green pulse) or idle (muted)",
      "Top model used by each client is shown",
      "Click View Traffic to jump to Live Traffic filtered to that client",
    ],
    tips: ["Client names are derived from the API key label, or 'local' for anonymous requests"],
  },
  {
    id: "playground",
    group: "Developer",
    title: "Playground",
    icon: "flask-conical",
    description: "Test prompts against any model instantly — without wiring up a full client.",
    howTo: [
      "Enter a system prompt (optional) and a user prompt",
      "Select a model from the dropdown (fetched from /api/v1/models)",
      "Set temperature (0-2) and max tokens",
      "Click Send — the response streams in with token usage, latency, and cost stats",
      "History shows your last 5 prompts — click to reload",
    ],
    tips: ["Use the Playground to A/B test models before committing them to a profile"],
  },
  {
    id: "prompt-inspector",
    group: "Developer",
    title: "Prompt Inspector",
    icon: "scan-search",
    description: "Inspect request metadata and a reconstructed compression estimate; the current implementation does not store the actual RTK before/after prompt.",
    howTo: [
      "View the request summary: client, model requested vs routed, reason for routing",
      "Token breakdown includes a reconstructed estimate for After RTK and Saved; it is not an authoritative measurement until RTK snapshots are persisted",
      "Before / After Compression panels show the full prompt content side by side with diff highlights",
      "Stats strip: Input, After RTK, Saved, Output, Total tokens",
    ],
  },

  // ---------- System ----------
  {
    id: "security",
    group: "System",
    title: "Security",
    icon: "shield-check",
    description: "Security posture, API key governance, and audit events. Provider API-key encryption at rest is still required before public production.",
    howTo: [
      "4 stat cards: Provider Keys count, API Keys count, Exposed Keys (red if >0), Failed Auth/hour",
      "API Keys table with enable/disable toggles and revoke (delete) actions",
      "Generate New Key directly from this page (same as API Keys page)",
      "Recent Security Events shows error requests (auth failures, upstream errors)",
    ],
  },
  {
    id: "database",
    group: "System",
    title: "Database",
    icon: "database",
    description: "Inspect and manage the local SQLite database.",
    howTo: [
      "View DB path, file size, and last modified time",
      "Table list shows all 7 tables with row counts (Provider, Account, ModelDef, Profile, ApiKey, Request, Setting)",
      "Run VACUUM to compact the database file",
      "Run Integrity Check to verify database health (PRAGMA integrity_check)",
      "Clear Request Logs to wipe all request history (irreversible — requires confirmation)",
    ],
    tips: ["The Request table grows fastest — clear it periodically or set up a retention policy"],
  },
  {
    id: "backup",
    group: "System",
    title: "Backup",
    icon: "archive",
    description: "Export and import gateway configuration snapshots.",
    howTo: [
      "Export: click Download Snapshot to get a JSON file with all providers, accounts, models, profiles, and settings",
      "Import: upload a snapshot JSON file, preview the counts, then click Import",
      "API keys are NEVER exported or imported — you must re-enter credentials after import for security",
    ],
    tips: ["Use backup to replicate your routing setup across machines", "Snapshots are human-readable JSON — you can edit them before importing"],
  },
  {
    id: "logs",
    group: "System",
    title: "Logs",
    icon: "scroll-text",
    description: "Live runtime log stream — router decisions, provider events, circuit breaker trips, and system actions.",
    howTo: [
      "Filter by level: All / Debug / Info / Warn / Error",
      "Filter by component: All / Router / Provider / Auth / Cache / TokenEngine / System",
      "Search log messages by keyword",
      "Click Clear to wipe the log buffer",
      "Logs auto-refresh every 2 seconds",
    ],
    tips: ["Logs are stored in-memory (ring buffer, 500 entries) — they reset on server restart"],
  },
  {
    id: "settings",
    group: "System",
    title: "Settings",
    icon: "settings",
    description: "Global gateway configuration — listen port, autopilot, cache policy, upstream sync.",
    howTo: [
      "Gateway section: set listen port, toggle autopilot, select default profile",
      "Routing Policy: default mode, max fallback depth, cost ceiling $/day",
      "Cache Policy: enable/disable cache, set TTL (minutes), semantic similarity threshold",
      "Upstream Sync: auto-merge from decolua/9router, sync cadence, conflict strategy",
      "Click Save Changes when done (disabled when no changes — dirty tracking shows UNSAVED badge)",
    ],
  },
];

const GROUPS = ["Getting Started", "Overview", "Routing", "AI", "Observability", "Developer", "System"];

export function ManualView() {
  const [activeSection, setActiveSection] = useState("getting-started");
  const [copied, setCopied] = useState<string | null>(null);
  const setView = useNoc((s) => s.setView);

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="space-y-3">
      <ViewHeader
        icon={BookOpen}
        title="Manual Book"
        subtitle="Complete user guide for every feature in the Z.ROUTER sidebar"
        badge={{ text: "GUIDE", tone: "cyan" }}
        actions={
          <a
            href="https://github.com/decolua/9router"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3 py-1.5 text-[11px] font-medium text-white/80 transition-colors hover:border-[var(--noc-cyan)]/40 hover:text-[var(--noc-cyan)]"
          >
            <ExternalLink className="h-3 w-3" /> Upstream Repo
          </a>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Table of Contents */}
        <div className="noc-panel h-fit p-3 lg:sticky lg:top-3">
          <div className="mb-2 flex items-center gap-2 px-1">
            <BookOpen className="h-3.5 w-3.5 text-[var(--noc-cyan)]" />
            <span className="text-[11px] font-bold uppercase tracking-wide text-white">Contents</span>
          </div>
          <div className="noc-scroll max-h-[70vh] space-y-3 overflow-y-auto pr-1">
            {GROUPS.map((group) => (
              <div key={group}>
                <div className="px-1.5 pb-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-[var(--muted-foreground)]/70">
                  {group}
                </div>
                <div className="space-y-0.5">
                  {SECTIONS.filter((s) => s.group === group).map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setActiveSection(s.id)}
                      className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                        activeSection === s.id
                          ? "bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]"
                          : "text-[var(--muted-foreground)] hover:bg-white/[0.03] hover:text-white/90"
                      }`}
                    >
                      <ChevronRight className={`h-3 w-3 shrink-0 transition-transform ${activeSection === s.id ? "rotate-90 text-[var(--noc-cyan)]" : ""}`} />
                      <span className="truncate">{s.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="min-w-0">
          {SECTIONS.filter((s) => s.group === (SECTIONS.find((x) => x.id === activeSection)?.group ?? "")).map((section) => (
            <div
              key={section.id}
              className={`${section.id === activeSection ? "block" : "hidden"} space-y-3`}
            >
              {/* Section header */}
              <div className="noc-panel noc-fade-up p-5">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[var(--noc-cyan)]/30 bg-[var(--noc-cyan)]/10 text-[var(--noc-cyan)]">
                    <Zap className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[18px] font-bold tracking-tight text-white">{section.title}</h2>
                      <Badge className="border-0 bg-[var(--noc-panel-2)] text-[10px] text-[var(--muted-foreground)]">
                        {section.group}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted-foreground)]">{section.description}</p>
                  </div>
                </div>
              </div>

              {/* How to use */}
              <div className="noc-panel noc-fade-up p-5">
                <h3 className="mb-3 flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-white">
                  <span className="grid h-5 w-5 place-items-center rounded bg-[var(--noc-cyan)]/15 text-[10px] font-bold text-[var(--noc-cyan)]">1</span>
                  How to use
                </h3>
                <ol className="space-y-2">
                  {section.howTo.map((step, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-[var(--noc-border)] bg-[var(--noc-panel-2)] text-[10px] font-bold text-[var(--noc-cyan)]">
                        {i + 1}
                      </span>
                      <span className="text-[12px] leading-relaxed text-white/85">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Tips */}
              {section.tips && section.tips.length > 0 && (
                <div className="noc-panel noc-fade-up border-[var(--noc-amber)]/20 p-5">
                  <h3 className="mb-3 flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-[var(--noc-amber)]">
                    <span className="grid h-5 w-5 place-items-center rounded bg-[var(--noc-amber)]/15 text-[10px] font-bold">!</span>
                    Tips
                  </h3>
                  <ul className="space-y-1.5">
                    {section.tips.map((tip, i) => (
                      <li key={i} className="flex items-start gap-2 text-[12px] leading-relaxed text-white/75">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--noc-amber)]" />
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Curl example */}
              {section.curl && (
                <div className="noc-panel noc-fade-up overflow-hidden">
                  <div className="flex items-center justify-between border-b border-[var(--noc-border)] px-4 py-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-white">Example</span>
                    <button
                      onClick={() => copyText(section.curl!, section.id)}
                      className="flex items-center gap-1 rounded border border-[var(--noc-border)] px-2 py-0.5 text-[10px] text-[var(--muted-foreground)] transition-colors hover:text-white"
                    >
                      {copied === section.id ? <Check className="h-3 w-3 text-[var(--noc-green)]" /> : <Copy className="h-3 w-3" />}
                      {copied === section.id ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <pre className="noc-scroll overflow-x-auto p-4 font-mono text-[11px] leading-relaxed text-[var(--noc-green)]/90">
                    {section.curl}
                  </pre>
                </div>
              )}

              {/* Navigation footer */}
              <div className="flex items-center justify-between border-t border-[var(--noc-border)] pt-3">
                <span className="text-[10px] text-[var(--muted-foreground)]">
                  Section {SECTIONS.findIndex((s) => s.id === section.id) + 1} of {SECTIONS.length}
                </span>
                <button
                  onClick={() => setView(section.id === "getting-started" ? "dashboard" : section.id)}
                  className="flex items-center gap-1.5 rounded-md border border-[var(--noc-cyan)]/30 bg-[var(--noc-cyan)]/10 px-3 py-1.5 text-[11px] font-medium text-[var(--noc-cyan)] transition-colors hover:bg-[var(--noc-cyan)]/20"
                >
                  Open {section.title} <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Z.ROUTER — Gateway types
// Shared types for the routing engine, adapters, and API layer.

export type ProviderKind = "zai" | "openai-compatible" | "anthropic-compatible";

export interface ProviderConfig {
  id: string;
  name: string;
  kind: ProviderKind;
  baseUrl?: string | null;
  enabled: boolean;
}

export interface AccountConfig {
  id: string;
  providerId: string;
  label: string;
  apiKey: string;
  quotaLimit: number;
  enabled: boolean;
}

export interface ModelDefConfig {
  id: string;
  providerId: string;
  name: string;
  alias?: string | null;
  contextLen: number;
  inputPrice: number;
  outputPrice: number;
  enabled: boolean;
}

export interface ProfileConfig {
  id: string;
  name: string;
  description: string;
  mode: "quality" | "balanced" | "cheap" | "fast" | "privacy" | "unlimited";
  chain: string[]; // modelDef ids, ordered [primary, ...fallbacks]
  active: boolean;
}

// Normalized chat message (internal canonical format)
export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  name?: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  model?: string; // requested model (may be remapped)
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
  // gateway context (not from client)
  __gw?: {
    clientName?: string;
    apiKeyId?: string;
    profileId?: string;
    format?: "openai" | "anthropic";
  };
}

export interface ChatResponse {
  content: string;
  model: string; // the model that actually answered
  provider: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  finishReason?: string;
}

export interface RouteResult {
  ok: boolean;
  response?: ChatResponse;
  error?: string;
  status: "ok" | "fallback" | "error";
  attempts: RouteAttempt[];
  taskType?: string;
  compression?: { originalTokens: number; compressedTokens: number; savedTokens: number; savingsPct: number; techniques: string[] };
}

export interface RouteAttempt {
  modelDefId: string;
  modelName: string;
  providerName: string;
  accountId?: string;
  accountLabel?: string;
  ok: boolean;
  latencyMs: number;
  error?: string;
  inputTokens?: number;
  outputTokens?: number;
}

// ---------- Format translation ----------

/** Convert Anthropic request body → canonical ChatRequest. */
export function fromAnthropic(body: any, headers: Headers): ChatRequest {
  const system: string =
    typeof body.system === "string"
      ? body.system
      : Array.isArray(body.system)
        ? body.system.map((s: any) => (typeof s === "string" ? s : s.text ?? "")).join("\n")
        : "";
  const messages: ChatMessage[] = [];
  if (system) messages.push({ role: "system", content: system });
  for (const m of body.messages ?? []) {
    const role = m.role === "assistant" ? "assistant" : "user";
    const content = typeof m.content === "string" ? m.content : (m.content ?? []).map((c: any) => c.text ?? "").join("\n");
    messages.push({ role, content });
  }
  return {
    messages,
    model: body.model,
    temperature: body.temperature,
    maxTokens: body.max_tokens,
    stream: body.stream ?? false,
    __gw: { format: "anthropic" },
  };
}

/** Convert canonical ChatResponse → Anthropic response body. */
export function toAnthropic(res: ChatResponse, requestId: string) {
  return {
    id: requestId,
    type: "message",
    role: "assistant",
    content: [{ type: "text", text: res.content }],
    model: res.model,
    stop_reason: res.finishReason ?? "end_turn",
    stop_sequence: null,
    usage: {
      input_tokens: res.inputTokens,
      output_tokens: res.outputTokens,
    },
  };
}

/** Convert OpenAI request body → canonical ChatRequest. */
export function fromOpenAI(body: any): ChatRequest {
  const messages: ChatMessage[] = (body.messages ?? []).map((m: any) => ({
    role: m.role ?? "user",
    content: typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.map((c: any) => c.text ?? "").join("\n") : "",
    name: m.name,
  }));
  return {
    messages,
    model: body.model,
    temperature: body.temperature,
    maxTokens: body.max_tokens,
    stream: body.stream ?? false,
    __gw: { format: "openai" },
  };
}

/** Convert canonical ChatResponse → OpenAI response body. */
export function toOpenAI(res: ChatResponse, requestId: string) {
  return {
    id: requestId,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model: res.model,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: res.content },
        finish_reason: res.finishReason ?? "stop",
      },
    ],
    usage: {
      prompt_tokens: res.inputTokens,
      completion_tokens: res.outputTokens,
      total_tokens: res.totalTokens,
    },
  };
}

// ---------- Token estimation ----------
// Rough: ~4 chars/token. Used for cost calc when provider doesn't return usage.
export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateInputTokens(messages: ChatMessage[]): number {
  return messages.reduce((s, m) => s + estimateTokens(m.content), 0);
}

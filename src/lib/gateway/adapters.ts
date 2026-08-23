// Z.ROUTER — Provider adapters
// Each adapter knows how to call one kind of backend and return a normalized ChatResponse.

import ZAI from "z-ai-web-dev-sdk";
import {
  type ChatRequest,
  type ChatResponse,
  type ProviderConfig,
  type AccountConfig,
  type ModelDefConfig,
  estimateTokens,
} from "./types";

export interface AdapterContext {
  provider: ProviderConfig;
  account: AccountConfig;
  model: ModelDefConfig;
}

// ---------- ZAI built-in adapter ----------
// Uses z-ai-web-dev-sdk — works out of the box, no external API key needed.

let zaiPromise: Promise<any> | null = null;
async function getZai() {
  if (!zaiPromise) zaiPromise = ZAI.create();
  return zaiPromise;
}

async function callZai(req: ChatRequest, ctx: AdapterContext): Promise<ChatResponse> {
  const start = Date.now();
  const zai = await getZai();

  // z-ai SDK expects system prompt as an 'assistant' message; map our canonical.
  const sdkMessages = req.messages.map((m) => {
    if (m.role === "system") return { role: "assistant" as const, content: m.content };
    return { role: m.role as "user" | "assistant", content: m.content };
  });

  const completion = await zai.chat.completions.create({
    messages: sdkMessages,
    thinking: { type: "disabled" },
  });

  const content = completion.choices?.[0]?.message?.content ?? "";
  if (!content) throw new Error("ZAI returned empty response");

  const inputTokens = completion.usage?.prompt_tokens ?? estimateTokens(req.messages.map((m) => m.content).join(""));
  const outputTokens = completion.usage?.completion_tokens ?? estimateTokens(content);

  return {
    content,
    model: ctx.model.name,
    provider: ctx.provider.name,
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    latencyMs: Date.now() - start,
    finishReason: completion.choices?.[0]?.finish_reason ?? "stop",
  };
}

// ---------- OpenAI-compatible adapter ----------
// Works with OpenAI, OpenRouter, DeepSeek, Together, Groq, Ollama (with OpenAI shim), etc.

async function callOpenAICompatible(req: ChatRequest, ctx: AdapterContext): Promise<ChatResponse> {
  const start = Date.now();
  const base = (ctx.provider.baseUrl ?? "https://api.openai.com/v1").replace(/\/$/, "");
  const url = `${base}/chat/completions`;

  const body: Record<string, unknown> = {
    model: ctx.model.name,
    messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
    stream: false,
  };
  if (req.temperature !== undefined) body.temperature = req.temperature;
  if (req.maxTokens !== undefined) body.max_tokens = req.maxTokens;

  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ctx.account.apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`HTTP ${resp.status}: ${errText.slice(0, 300)}`);
  }

  const data = await resp.json();
  const content = data.choices?.[0]?.message?.content ?? "";
  if (!content) throw new Error("Empty response from provider");

  const inputTokens = data.usage?.prompt_tokens ?? estimateTokens(req.messages.map((m) => m.content).join(""));
  const outputTokens = data.usage?.completion_tokens ?? estimateTokens(content);

  return {
    content,
    model: data.model ?? ctx.model.name,
    provider: ctx.provider.name,
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    latencyMs: Date.now() - start,
    finishReason: data.choices?.[0]?.finish_reason ?? "stop",
  };
}

// ---------- Anthropic-compatible adapter ----------

async function callAnthropicCompatible(req: ChatRequest, ctx: AdapterContext): Promise<ChatResponse> {
  const start = Date.now();
  const base = (ctx.provider.baseUrl ?? "https://api.anthropic.com/v1").replace(/\/$/, "");
  const url = `${base}/messages`;

  // Split system from messages
  const systemMsgs = req.messages.filter((m) => m.role === "system");
  const convoMsgs = req.messages.filter((m) => m.role !== "system");
  const system = systemMsgs.map((m) => m.content).join("\n");

  const body: Record<string, unknown> = {
    model: ctx.model.name,
    max_tokens: req.maxTokens ?? 4096,
    messages: convoMsgs.map((m) => ({ role: m.role, content: m.content })),
  };
  if (system) body.system = system;
  if (req.temperature !== undefined) body.temperature = req.temperature;

  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ctx.account.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`HTTP ${resp.status}: ${errText.slice(0, 300)}`);
  }

  const data = await resp.json();
  const content = (data.content ?? []).map((c: any) => c.text ?? "").join("\n");
  if (!content) throw new Error("Empty response from provider");

  const inputTokens = data.usage?.input_tokens ?? estimateTokens(req.messages.map((m) => m.content).join(""));
  const outputTokens = data.usage?.output_tokens ?? estimateTokens(content);

  return {
    content,
    model: data.model ?? ctx.model.name,
    provider: ctx.provider.name,
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    latencyMs: Date.now() - start,
    finishReason: data.stop_reason ?? "end_turn",
  };
}

// ---------- Dispatcher ----------

export async function callProvider(req: ChatRequest, ctx: AdapterContext): Promise<ChatResponse> {
  switch (ctx.provider.kind) {
    case "zai":
      return callZai(req, ctx);
    case "openai-compatible":
      return callOpenAICompatible(req, ctx);
    case "anthropic-compatible":
      return callAnthropicCompatible(req, ctx);
    default:
      throw new Error(`Unknown provider kind: ${ctx.provider.kind as string}`);
  }
}

// ---------- Streaming support ----------
// Yields text chunks as they arrive from the provider. Falls back to a single
// chunk if the provider SDK doesn't support native streaming (ZAI).

export interface StreamChunk {
  delta: string;
  done?: boolean;
}

export async function* streamProvider(req: ChatRequest, ctx: AdapterContext): AsyncGenerator<StreamChunk> {
  switch (ctx.provider.kind) {
    case "openai-compatible":
      yield* streamOpenAICompatible(req, ctx);
      return;
    case "anthropic-compatible":
      yield* streamAnthropicCompatible(req, ctx);
      return;
    case "zai":
    default:
      // ZAI SDK doesn't expose streaming in our wrapper — fall back to non-stream
      // and emit the whole content as one chunk. Clients still get a response.
      const res = await callZai(req, ctx);
      yield { delta: res.content };
      yield { delta: "", done: true };
      return;
  }
}

async function* streamOpenAICompatible(req: ChatRequest, ctx: AdapterContext): AsyncGenerator<StreamChunk> {
  const base = (ctx.provider.baseUrl ?? "https://api.openai.com/v1").replace(/\/$/, "");
  const url = `${base}/chat/completions`;
  const body: Record<string, unknown> = {
    model: ctx.model.name,
    messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
    stream: true,
  };
  if (req.temperature !== undefined) body.temperature = req.temperature;
  if (req.maxTokens !== undefined) body.max_tokens = req.maxTokens;

  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ctx.account.apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok || !resp.body) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`HTTP ${resp.status}: ${errText.slice(0, 300)}`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (data === "[DONE]") {
        yield { delta: "", done: true };
        return;
      }
      try {
        const json = JSON.parse(data);
        const delta = json.choices?.[0]?.delta?.content ?? "";
        if (delta) yield { delta };
      } catch {
        // partial JSON — skip, will be completed on next chunk
      }
    }
  }
  yield { delta: "", done: true };
}

async function* streamAnthropicCompatible(req: ChatRequest, ctx: AdapterContext): AsyncGenerator<StreamChunk> {
  const base = (ctx.provider.baseUrl ?? "https://api.anthropic.com/v1").replace(/\/$/, "");
  const url = `${base}/messages`;
  const systemMsgs = req.messages.filter((m) => m.role === "system");
  const convoMsgs = req.messages.filter((m) => m.role !== "system");
  const system = systemMsgs.map((m) => m.content).join("\n");
  const body: Record<string, unknown> = {
    model: ctx.model.name,
    max_tokens: req.maxTokens ?? 4096,
    messages: convoMsgs.map((m) => ({ role: m.role, content: m.content })),
    stream: true,
  };
  if (system) body.system = system;
  if (req.temperature !== undefined) body.temperature = req.temperature;

  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ctx.account.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok || !resp.body) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`HTTP ${resp.status}: ${errText.slice(0, 300)}`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      try {
        const json = JSON.parse(data);
        if (json.type === "content_block_delta" && json.delta?.text) {
          yield { delta: json.delta.text };
        }
        if (json.type === "message_stop") {
          yield { delta: "", done: true };
          return;
        }
      } catch {
        // partial
      }
    }
  }
  yield { delta: "", done: true };
}

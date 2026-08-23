// Z.ROUTER — RTK (Request Token Kompressor)
// Real prompt compression engine. Reduces token count before sending to providers.
// Techniques: system prompt dedup, tool definition dedup, whitespace trim,
// redundant content removal, context window trimming.

import { logger } from "./logger";
import type { ChatMessage } from "./types";

export interface CompressionResult {
  originalTokens: number;
  compressedTokens: number;
  savedTokens: number;
  savingsPct: number;
  techniques: string[];
  messages: ChatMessage[];
}

// Rough token estimate (~4 chars/token)
function estTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function estMessageTokens(msgs: ChatMessage[]): number {
  return msgs.reduce((s, m) => s + estTokens(m.content) + 4, 0); // +4 per message overhead
}

// ---------- Technique 1: System prompt dedup ----------
// Many clients send the same system prompt on every request. If we see repeated
// blocks (e.g. tool definitions appear multiple times), dedup them.
function dedupSystemPrompt(content: string): { content: string; saved: number; deduped: boolean } {
  // Split into lines, find duplicate blocks (e.g. repeated tool defs)
  const lines = content.split("\n");
  const seen = new Set<string>();
  const out: string[] = [];
  let saved = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    // Skip empty lines (don't dedup those — they're formatting)
    if (!trimmed) {
      out.push(line);
      continue;
    }
    // Dedup lines that look like tool/function definitions (long lines starting with <tool, function, {)
    if (trimmed.length > 80 && /^(<tool|function|\{|def |class )/i.test(trimmed)) {
      const key = trimmed.slice(0, 200); // key on first 200 chars
      if (seen.has(key)) {
        saved += estTokens(line);
        continue; // skip duplicate
      }
      seen.add(key);
    }
    out.push(line);
  }

  return { content: out.join("\n"), saved, deduped: saved > 0 };
}

// ---------- Technique 2: Whitespace + comment trim ----------
function trimWhitespace(content: string): { content: string; saved: number } {
  const original = estTokens(content);
  // Collapse multiple blank lines into one
  let trimmed = content.replace(/\n{3,}/g, "\n\n");
  // Trim trailing whitespace per line
  trimmed = trimmed.split("\n").map((l) => l.replace(/\s+$/, "")).join("\n");
  // Remove leading/trailing whitespace
  trimmed = trimmed.trim();
  const after = estTokens(trimmed);
  return { content: trimmed, saved: original - after };
}

// ---------- Technique 3: Remove redundant tool definitions ----------
// If the same tool is defined in both system prompt and messages, keep only one.
function removeRedundantTools(messages: ChatMessage[]): { messages: ChatMessage[]; saved: number } {
  if (messages.length < 2) return { messages, saved: 0 };

  // Extract tool names from system message
  const sysMsg = messages.find((m) => m.role === "system");
  if (!sysMsg) return { messages, saved: 0 };

  const toolNames = new Set<string>();
  const toolMatches = sysMsg.content.matchAll(/"name"\s*:\s*"([^"]+)"/g);
  for (const m of toolMatches) toolNames.add(m[1]);

  if (toolNames.size === 0) return { messages, saved: 0 };

  let saved = 0;
  const out = messages.map((m) => {
    if (m.role === "system") return m; // don't touch system
    // Check if user/assistant message repeats tool definitions
    if (m.content.includes('"name"') && m.content.length > 500) {
      let content = m.content;
      for (const name of toolNames) {
        // Remove duplicate tool JSON blocks
        const re = new RegExp(`\\{[^{}]*"name"\\s*:\\s*"${name}"[^{}]*\\}`, "g");
        const before = content;
        content = content.replace(re, "");
        if (content.length < before.length) saved += estTokens(before.slice(content.length));
      }
      return { ...m, content: content.trim() || m.content };
    }
    return m;
  });

  return { messages: out, saved };
}

// ---------- Technique 4: Context window trimming (Headroom) ----------
// If total tokens exceed a threshold, trim older messages (keep system + last N)
function trimContextWindow(messages: ChatMessage[], maxTokens: number = 100000): { messages: ChatMessage[]; saved: number } {
  const total = estMessageTokens(messages);
  if (total <= maxTokens) return { messages, saved: 0 };

  // Keep system messages + last N conversation messages
  const system = messages.filter((m) => m.role === "system");
  const convo = messages.filter((m) => m.role !== "system");

  let kept = [...convo];
  while (estMessageTokens([...system, ...kept]) > maxTokens && kept.length > 2) {
    // Remove oldest non-system message (but keep at least 2)
    kept = kept.slice(1);
  }

  const trimmed = [...system, ...kept];
  const saved = total - estMessageTokens(trimmed);
  logger.info("TokenEngine", `Headroom: trimmed ${saved} tokens (kept ${kept.length}/${convo.length} messages)`);
  return { messages: trimmed, saved };
}

// ---------- Main compress function ----------
export function compressMessages(messages: ChatMessage[]): CompressionResult {
  const originalTokens = estMessageTokens(messages);
  const techniques: string[] = [];
  let working = [...messages];
  let totalSaved = 0;

  // 1. System prompt dedup
  const sysIdx = working.findIndex((m) => m.role === "system");
  if (sysIdx >= 0) {
    const result = dedupSystemPrompt(working[sysIdx].content);
    if (result.deduped) {
      working[sysIdx] = { ...working[sysIdx], content: result.content };
      totalSaved += result.saved;
      techniques.push("system-dedup");
    }
  }

  // 2. Remove redundant tool definitions
  const toolResult = removeRedundantTools(working);
  if (toolResult.saved > 0) {
    working = toolResult.messages;
    totalSaved += toolResult.saved;
    techniques.push("tool-dedup");
  }

  // 3. Whitespace trim (all messages)
  working = working.map((m) => {
    const r = trimWhitespace(m.content);
    totalSaved += r.saved;
    return { ...m, content: r.content };
  });
  if (totalSaved > 0) techniques.push("whitespace-trim");

  // 4. Context window trimming (Headroom)
  const ctxResult = trimContextWindow(working);
  if (ctxResult.saved > 0) {
    working = ctxResult.messages;
    totalSaved += ctxResult.saved;
    techniques.push("headroom-trim");
  }

  const compressedTokens = estMessageTokens(working);
  const savingsPct = originalTokens > 0 ? +((totalSaved / originalTokens) * 100).toFixed(1) : 0;

  if (savingsPct > 0) {
    logger.info("TokenEngine", `RTK compressed ${originalTokens}→${compressedTokens} tokens (-${savingsPct}%, techniques: ${techniques.join(",")})`);
  }

  return {
    originalTokens,
    compressedTokens,
    savedTokens: totalSaved,
    savingsPct,
    techniques,
    messages: working,
  };
}

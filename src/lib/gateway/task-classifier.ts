// Z.ROUTER — Task Classifier
// Classifies incoming prompts into task types so the router can pick the best model.
// Keyword-based heuristic (fast, no extra LLM call).

export type TaskType = "coding" | "architecture" | "debugging" | "simple" | "long-context" | "reasoning" | "private" | "general";

export interface ClassificationResult {
  task: TaskType;
  confidence: number;
  reason: string;
}

const PATTERNS: { task: TaskType; patterns: RegExp; reason: string }[] = [
  {
    task: "debugging",
    patterns: /\b(bug|error|crash|fix|broken|debug|stack trace|exception|traceback|undefined|null pointer|segfault|not working|fail)\b/i,
    reason: "debug/error keywords detected",
  },
  {
    task: "coding",
    patterns: /\b(function|class|method|implement|write code|create|build|refactor|api|endpoint|component|hook|module|script|snippet)\b/i,
    reason: "code creation keywords",
  },
  {
    task: "architecture",
    patterns: /\b(architecture|design pattern|system design|database schema|microservice|scalable|infrastructure|design|structure|plan|roadmap)\b/i,
    reason: "architecture/design keywords",
  },
  {
    task: "reasoning",
    patterns: /\b(why|explain|analyze|compare|reason|think|evaluate|pros and cons|tradeoff|decision|strategy)\b/i,
    reason: "reasoning/analysis keywords",
  },
  {
    task: "private",
    patterns: /\b(secret|password|api key|token|credential|private|sensitive|confidential|internal)\b/i,
    reason: "sensitive data keywords — prefer local model",
  },
];

export function classifyTask(messages: { role: string; content: string }[]): ClassificationResult {
  const text = messages.map((m) => m.content).join(" ");
  const tokenEstimate = Math.ceil(text.length / 4);

  // Long context check (>32K tokens estimated)
  if (tokenEstimate > 32000) {
    return { task: "long-context", confidence: 0.9, reason: `estimated ${tokenEstimate} tokens (>32K)` };
  }

  // Simple question check (short + question word)
  if (tokenEstimate < 50 && /\b(what|who|when|where|hi|hello|hey|thanks)\b/i.test(text)) {
    return { task: "simple", confidence: 0.8, reason: "short question/greeting" };
  }

  // Pattern matching
  for (const { task, patterns, reason } of PATTERNS) {
    if (patterns.test(text)) {
      return { task, confidence: 0.75, reason };
    }
  }

  return { task: "general", confidence: 0.5, reason: "no specific pattern matched" };
}

// Map task type → preferred model characteristics (for routing hints)
export const TASK_MODEL_HINTS: Record<TaskType, { preferContext: number; preferCost: "low" | "medium" | "high"; preferLocal: boolean }> = {
  coding: { preferContext: 128000, preferCost: "medium", preferLocal: false },
  architecture: { preferContext: 200000, preferCost: "high", preferLocal: false },
  debugging: { preferContext: 128000, preferCost: "medium", preferLocal: false },
  simple: { preferContext: 32000, preferCost: "low", preferLocal: false },
  "long-context": { preferContext: 1000000, preferCost: "medium", preferLocal: false },
  reasoning: { preferContext: 128000, preferCost: "high", preferLocal: false },
  private: { preferContext: 32768, preferCost: "low", preferLocal: true },
  general: { preferContext: 128000, preferCost: "medium", preferLocal: false },
};

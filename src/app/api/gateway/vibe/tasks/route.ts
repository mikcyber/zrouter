import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/gateway/seed";
import { route } from "@/lib/gateway/engine";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const maxDuration = 120;

type Priority = "high" | "medium" | "low";

interface PlannedTask {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  files: string[];
}

interface TaskPlanInput {
  description: string;
  projectContext?: string;
  modelId?: string;
}

const TASK_PLANNER_SYSTEM = `You create short, actionable coding task lists.
Return JSON only with this exact shape:
{"tasks":[{"title":"string","description":"string","priority":"high|medium|low","files":["relative/path"]}]}
Rules:
- Return 3 to 7 tasks ordered by implementation sequence.
- Each task must be concrete and testable.
- File paths must be relative to the selected project workspace; use [] when unknown.
- Do not include shell commands, secrets, absolute paths, or prose outside JSON.`;

function fallbackPlan(description: string): PlannedTask[] {
  const subject = description.trim().replace(/\s+/g, " ").slice(0, 120) || "the requested feature";
  return [
    { id: "task-1", title: "Review workspace context", description: `Identify the existing modules and constraints relevant to ${subject}.`, priority: "high", files: [] },
    { id: "task-2", title: "Implement the feature", description: `Add the smallest production-ready implementation for ${subject}.`, priority: "high", files: [] },
    { id: "task-3", title: "Verify integration", description: "Run the relevant type checks, tests, and user-flow validation before saving changes.", priority: "medium", files: [] },
  ];
}

function extractJson(content: string): unknown {
  const unfenced = content.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "").trim();
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Planner did not return JSON");
  return JSON.parse(unfenced.slice(start, end + 1));
}

function normalizePlan(value: unknown): PlannedTask[] {
  const rawTasks = (value as { tasks?: unknown })?.tasks;
  if (!Array.isArray(rawTasks)) throw new Error("Task list is missing");
  const tasks = rawTasks.slice(0, 7).flatMap((item, index): PlannedTask[] => {
    if (!item || typeof item !== "object") return [];
    const task = item as Record<string, unknown>;
    const title = typeof task.title === "string" ? task.title.trim().slice(0, 120) : "";
    const description = typeof task.description === "string" ? task.description.trim().slice(0, 400) : "";
    if (!title || !description) return [];
    const priority: Priority = task.priority === "high" || task.priority === "low" ? task.priority : "medium";
    const files = Array.isArray(task.files)
      ? task.files.filter((path): path is string => typeof path === "string" && !path.startsWith("/") && !/^[A-Za-z]:[\\/]/.test(path)).slice(0, 6)
      : [];
    return [{ id: `task-${index + 1}`, title, description, priority, files }];
  });
  if (tasks.length === 0) throw new Error("Task list is empty");
  return tasks;
}

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json() as TaskPlanInput;
    if (!body.description || typeof body.description !== "string" || !body.description.trim()) {
      return NextResponse.json({ ok: false, error: "description is required" }, { status: 400 });
    }

    const profile = await db.profile.findFirst({ where: { active: true } });
    let model: string | undefined;
    if (body.modelId) {
      const modelDef = await db.modelDef.findUnique({ where: { id: body.modelId } });
      model = modelDef?.name;
    }

    const result = await route({
      messages: [
        { role: "system", content: TASK_PLANNER_SYSTEM },
        { role: "user", content: `Request:\n${body.description.trim()}${body.projectContext ? `\n\n${body.projectContext}` : ""}` },
      ],
      maxTokens: 1200,
      model,
      __gw: { clientName: "vibe-task-planner", format: "openai", profileId: profile?.id },
    } as any);

    if (!result.ok || !result.response) {
      return NextResponse.json({ ok: true, source: "fallback", tasks: fallbackPlan(body.description) });
    }

    try {
      const tasks = normalizePlan(extractJson(result.response.content));
      return NextResponse.json({ ok: true, source: "ai", tasks });
    } catch {
      return NextResponse.json({ ok: true, source: "fallback", tasks: fallbackPlan(body.description) });
    }
  } catch (error: any) {
    return NextResponse.json({ ok: true, source: "fallback", tasks: fallbackPlan("the requested feature"), warning: error.message });
  }
}

// Z.ROUTER — /api/gateway/skills/list
// GET: returns the catalog of available skills the Vibe Coding engine can invoke.

import { NextResponse } from "next/server";

export const runtime = "nodejs";

interface Skill {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: "search" | "vision" | "generate" | "audio" | "project";
  endpoint: string;
  inputs: string[];
}

const SKILLS: Skill[] = [
  {
    id: "web-search",
    name: "Web Search",
    description: "Search the web for latest docs, examples, and best practices before generating code",
    icon: "search",
    category: "search",
    endpoint: "/api/gateway/skills/web-search",
    inputs: ["query"],
  },
  {
    id: "web-read",
    name: "Web Reader",
    description: "Read and extract content from a documentation URL to use as context",
    icon: "globe",
    category: "search",
    endpoint: "/api/gateway/skills/web-read",
    inputs: ["url"],
  },
  {
    id: "image-gen",
    name: "Image Generation",
    description: "Generate UI mockups or visual references from a description",
    icon: "image",
    category: "generate",
    endpoint: "/api/gateway/skills/image-gen",
    inputs: ["prompt", "size?"],
  },
  {
    id: "vision",
    name: "Vision (VLM)",
    description: "Analyze an uploaded screenshot or image to understand existing UI/code",
    icon: "eye",
    category: "vision",
    endpoint: "/api/gateway/skills/vision",
    inputs: ["image", "prompt"],
  },
  {
    id: "project-notes",
    name: "Local Notes",
    description: "Read bounded Markdown and text notes inside the selected workspace only",
    icon: "file-text",
    category: "project",
    endpoint: "/api/gateway/skills/project-notes",
    inputs: ["query?"],
  },
  {
    id: "github",
    name: "GitHub Context",
    description: "Use repository metadata and open issues as planning context; public repos work without a token",
    icon: "github",
    category: "project",
    endpoint: "/api/gateway/skills/github",
    inputs: ["repository"],
  },
  {
    id: "notion",
    name: "Notion Page",
    description: "Read approved Notion page blocks through a server-side NOTION_TOKEN",
    icon: "notebook",
    category: "project",
    endpoint: "/api/gateway/skills/notion",
    inputs: ["pageId"],
  },
];

export async function GET() {
  return NextResponse.json({ skills: SKILLS });
}

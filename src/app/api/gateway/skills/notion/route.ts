import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const NOTION_VERSION = process.env.NOTION_VERSION?.trim() || "2025-09-03";
const PAGE_ID_PATTERN = /^[0-9a-fA-F-]{32,36}$/;

function textFromRichText(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value.map((part) => typeof part?.plain_text === "string" ? part.plain_text : "").join("");
}

function blockText(block: Record<string, any>): string {
  const payload = block[block.type] as Record<string, unknown> | undefined;
  if (!payload) return "";
  const text = textFromRichText(payload.rich_text);
  return text ? `${block.type}: ${text}` : "";
}

export async function POST(req: NextRequest) {
  try {
    const token = process.env.NOTION_TOKEN?.trim();
    if (!token) {
      return NextResponse.json({ ok: false, error: "NOTION_TOKEN is not configured on this Z.ROUTER server" }, { status: 400 });
    }

    const body = await req.json();
    const pageId = typeof body?.pageId === "string" ? body.pageId.trim() : "";
    if (!PAGE_ID_PATTERN.test(pageId)) {
      return NextResponse.json({ ok: false, error: "A Notion page ID is required" }, { status: 400 });
    }

    const response = await fetch(`https://api.notion.com/v1/blocks/${pageId}/children?page_size=50`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": NOTION_VERSION,
      },
      cache: "no-store",
    });
    if (!response.ok) {
      return NextResponse.json({ ok: false, error: `Notion request failed (${response.status})` }, { status: response.status });
    }

    const data = await response.json() as { results?: unknown[]; has_more?: boolean };
    const blocks = Array.isArray(data.results) ? data.results.slice(0, 50) : [];
    const content = blocks
      .filter((block): block is Record<string, any> => Boolean(block) && typeof block === "object" && typeof (block as { type?: unknown }).type === "string")
      .map(blockText)
      .filter(Boolean)
      .join("\n")
      .slice(0, 12_000);

    return NextResponse.json({ ok: true, content, blocks: blocks.length, hasMore: Boolean(data.has_more) });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

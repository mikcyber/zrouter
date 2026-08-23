import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const REPOSITORY_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const GITHUB_API_VERSION = "2026-03-10";

function githubHeaders(): HeadersInit {
  const headers: HeadersInit = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": GITHUB_API_VERSION,
    "User-Agent": "zrouter-vibe-coding",
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const repository = typeof body?.repository === "string" ? body.repository.trim() : "";
    if (!REPOSITORY_PATTERN.test(repository)) {
      return NextResponse.json({ ok: false, error: "Repository must use owner/name format" }, { status: 400 });
    }

    const [repositoryResponse, issuesResponse] = await Promise.all([
      fetch(`https://api.github.com/repos/${repository}`, { headers: githubHeaders(), cache: "no-store" }),
      fetch(`https://api.github.com/repos/${repository}/issues?state=open&per_page=10`, { headers: githubHeaders(), cache: "no-store" }),
    ]);

    if (!repositoryResponse.ok) {
      return NextResponse.json({ ok: false, error: `GitHub repository request failed (${repositoryResponse.status})` }, { status: repositoryResponse.status });
    }

    const repo = await repositoryResponse.json() as Record<string, unknown>;
    const issuePayload = issuesResponse.ok ? await issuesResponse.json() : [];
    const issues = Array.isArray(issuePayload)
      ? issuePayload.filter((issue) => !issue?.pull_request).slice(0, 10).map((issue) => ({
        number: issue.number,
        title: typeof issue.title === "string" ? issue.title.slice(0, 180) : "Untitled issue",
        body: typeof issue.body === "string" ? issue.body.slice(0, 600) : "",
        labels: Array.isArray(issue.labels) ? issue.labels.map((label) => label?.name).filter((name): name is string => typeof name === "string").slice(0, 6) : [],
      }))
      : [];

    const context = {
      repository: {
        fullName: repo.full_name,
        description: repo.description,
        defaultBranch: repo.default_branch,
        language: repo.language,
        topics: Array.isArray(repo.topics) ? repo.topics.slice(0, 10) : [],
        openIssues: repo.open_issues_count,
        updatedAt: repo.updated_at,
      },
      openIssues: issues,
    };

    return NextResponse.json({ ok: true, context, authenticated: Boolean(process.env.GITHUB_TOKEN?.trim()) });
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

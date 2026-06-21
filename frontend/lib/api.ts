// Thin client for the Graze Code FastAPI backend (server.py).
// Streams live agent events over Server-Sent Events (SSE).

import type { AgentId } from "./agents";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

export interface BuildEvent {
  type: "status" | "file" | "done" | "error";
  agent: string;
  message?: string;
  file?: string;
  time?: string;
  output?: string;
  project_name?: string;
  files?: string[];
  preview_url?: string;
  diff?: string;
}

export interface ProjectInfo {
  name: string;
  files: string[];
  preview_url: string;
}

export type MessageSource = "build" | "code" | "ask";

export interface ChatHistoryEntry {
  role: "user" | "assistant";
  content: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "agent";
  content: string;
  agent?: AgentId;
  source?: MessageSource;
  /** Paired user question for Ask answers (enables "Apply as change"). */
  askQuestion?: string;
}

export function newMessageId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Absolute URL for a backend-relative path (e.g. a preview_url). */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${API_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
}

export async function checkHealth(): Promise<{ status: string; has_api_key: boolean } | null> {
  try {
    const res = await fetch(`${API_BASE}/api/health`, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** POST `body` to `path` and dispatch each SSE event. Resolves at stream end. */
async function streamSSE(
  path: string,
  body: unknown,
  opts: { onEvent: (e: BuildEvent) => void; signal?: AbortSignal },
): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: opts.signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Backend responded ${res.status}. Is the API running on ${API_BASE}?`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE frames are separated by a blank line.
    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const frame = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const line = frame.split("\n").find((l) => l.startsWith("data:"));
      if (!line) continue;
      const json = line.slice(5).trim();
      if (!json) continue;
      try {
        opts.onEvent(JSON.parse(json) as BuildEvent);
      } catch {
        // Ignore malformed frames.
      }
    }
  }
}

/** Build a brand-new site from a prompt (live events via SSE). */
export function runBuild(
  prompt: string,
  opts: { onEvent: (e: BuildEvent) => void; signal?: AbortSignal },
): Promise<void> {
  return streamSSE("/api/build", { prompt }, opts);
}

export type ChatMode = "code" | "ask";

/** Iterate on an existing project with a chat message (live events via SSE). */
export function runChat(
  args: { project_name: string; message: string; history: ChatHistoryEntry[]; mode: ChatMode },
  opts: { onEvent: (e: BuildEvent) => void; signal?: AbortSignal },
): Promise<void> {
  return streamSSE("/api/chat", args, opts);
}

export async function getProjects(): Promise<ProjectInfo[]> {
  try {
    const res = await fetch(`${API_BASE}/api/projects`, { cache: "no-store" });
    if (!res.ok) return [];
    const data = await res.json();
    return data.projects ?? [];
  } catch {
    return [];
  }
}

export async function getFile(project: string, path: string): Promise<string> {
  const res = await fetch(
    `${API_BASE}/api/file?project=${encodeURIComponent(project)}&path=${encodeURIComponent(path)}`,
    { cache: "no-store" },
  );
  if (!res.ok) throw new Error(`Could not read ${path} (${res.status}).`);
  const data = await res.json();
  return data.content ?? "";
}

export async function getDiff(project: string): Promise<string> {
  try {
    const res = await fetch(`${API_BASE}/api/diff?project=${encodeURIComponent(project)}`, {
      cache: "no-store",
    });
    if (!res.ok) return "";
    const data = await res.json();
    return data.diff ?? "";
  } catch {
    return "";
  }
}

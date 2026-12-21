// Client for the v0.2.2 conversational-workspace API.

export interface Project {
  id: string;
  name: string;
  instructions: string | null;
}

export interface ProjectMember {
  user_id: string;
  role: "owner" | "editor" | "viewer";
  added_by: string | null;
  created_at: string;
}

export interface Conversation {
  id: string;
  projectId: string | null;
  title: string;
  model: string | null;
  archivedAt: string | null;
  updatedAt: string;
}

export interface Message {
  id: number;
  role: "user" | "assistant" | "system";
  content: string;
  model: string | null;
  costUsd: number;
  status: "ok" | "aborted" | "error";
}

export interface Attachment {
  kind: "file";
  name: string;
  content: string;
  mediaType?: string;
}

interface ClientOpts {
  apiBase: string;
  headers: () => HeadersInit;
}

async function req<T>(
  opts: ClientOpts,
  path: string,
  init?: RequestInit,
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const res = await fetch(`${opts.apiBase}${path}`, { ...init, headers: opts.headers() });
  let data: T | null = null;
  try {
    data = (await res.json()) as T;
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}

export function workspaceClient(opts: ClientOpts) {
  return {
    listProjects: () => req<{ projects: Project[] }>(opts, "/api/projects"),
    createProject: (name: string, instructions?: string | null) =>
      req<{ project: Project }>(opts, "/api/projects", {
        method: "POST",
        body: JSON.stringify({ name, instructions }),
      }),
    updateProject: (id: string, patch: { name?: string; instructions?: string | null }) =>
      req<{ project: Project }>(opts, `/api/projects/${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }),
    deleteProject: (id: string) =>
      req<{ deleted: boolean }>(opts, `/api/projects/${id}`, { method: "DELETE" }),
    listProjectMembers: (projectId: string) =>
      req<{ members: ProjectMember[] }>(opts, `/api/projects/${projectId}/members`),
    addProjectMember: (projectId: string, email: string, role: "editor" | "viewer") =>
      req<{ member: { user_id: string; role: "editor" | "viewer" }; detail?: string }>(
        opts,
        `/api/projects/${projectId}/members`,
        { method: "POST", body: JSON.stringify({ email, role }) },
      ),
    updateProjectMemberRole: (projectId: string, userId: string, role: "editor" | "viewer") =>
      req<{ member: { user_id: string; role: "editor" | "viewer" } }>(
        opts,
        `/api/projects/${projectId}/members/${userId}`,
        { method: "PATCH", body: JSON.stringify({ role }) },
      ),
    removeProjectMember: (projectId: string, userId: string) =>
      req<{ removed: string }>(opts, `/api/projects/${projectId}/members/${userId}`, {
        method: "DELETE",
      }),
    listConversations: (params?: { projectId?: string; q?: string; archived?: boolean }) => {
      const qs = new URLSearchParams();
      if (params?.projectId) qs.set("project_id", params.projectId);
      if (params?.q) qs.set("q", params.q);
      if (params?.archived !== undefined) qs.set("archived", String(params.archived));
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return req<{ conversations: Conversation[] }>(opts, `/api/conversations${suffix}`);
    },
    createConversation: (projectId?: string | null) =>
      req<{ conversation: Conversation }>(opts, "/api/conversations", {
        method: "POST",
        body: JSON.stringify({ project_id: projectId ?? null }),
      }),
    updateConversation: (
      id: string,
      patch: { title?: string; archived?: boolean; project_id?: string | null },
    ) =>
      req<{ conversation: Conversation }>(opts, `/api/conversations/${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }),
    deleteConversation: (id: string) =>
      req<{ deleted: boolean }>(opts, `/api/conversations/${id}`, { method: "DELETE" }),
    listMessages: (id: string) => req<{ messages: Message[] }>(opts, `/api/conversations/${id}/messages`),

    /** Streams the assistant reply; calls onChunk with each text delta. */
    async sendMessage(
      conversationId: string,
      content: string,
      attachments: Attachment[],
      onChunk: (text: string) => void,
      signal?: AbortSignal,
    ): Promise<{ ok: boolean; error?: string }> {
      const res = await fetch(`${opts.apiBase}/api/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: opts.headers(),
        signal,
        body: JSON.stringify({ content, attachments }),
      });
      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const j = (await res.json()) as { detail?: string };
          if (j.detail) detail = j.detail;
        } catch {
          // non-JSON error
        }
        return { ok: false, error: detail };
      }
      await consumeSse(res, onChunk);
      return { ok: true };
    },

    async retry(conversationId: string, onChunk: (text: string) => void, signal?: AbortSignal) {
      const res = await fetch(
        `${opts.apiBase}/api/conversations/${conversationId}/messages/retry`,
        { method: "POST", headers: opts.headers(), signal },
      );
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      await consumeSse(res, onChunk);
      return { ok: true };
    },
  };
}

async function consumeSse(res: Response, onChunk: (text: string) => void): Promise<void> {
  const reader = res.body?.getReader();
  if (!reader) return;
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
      const raw = trimmed.slice(5).trim();
      if (!raw || raw === "[DONE]") continue;
      try {
        const chunk = JSON.parse(raw) as { choices?: Array<{ delta?: { content?: string } }> };
        for (const choice of chunk.choices ?? []) {
          if (choice.delta?.content) onChunk(choice.delta.content);
        }
      } catch {
        // partial JSON line
      }
    }
  }
}

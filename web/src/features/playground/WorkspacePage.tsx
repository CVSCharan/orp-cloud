import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  FilePlus2,
  FolderPlus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings2,
  Square,
  Trash2,
  Users,
} from "lucide-react";
import type { AuthMeState } from "../../types";
import {
  type Attachment,
  type Conversation,
  type Message,
  type Project,
  type ProjectMember,
  workspaceClient,
} from "../../services/workspace";

interface WorkspacePageProps {
  authMe: AuthMeState;
  apiBase: string;
  headers: () => HeadersInit;
  onNavigate: (route: "byok") => void;
}

function renderMarkdownLite(text: string): string {
  // Intentionally minimal: escape HTML, then code fences and inline code.
  const esc = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const parts = esc.split(/```/);
  return parts
    .map((part, i) =>
      i % 2 === 1
        ? `<pre class="block overflow-auto rounded-lg bg-zinc-100 dark:bg-zinc-950 p-3 font-mono text-xs my-2"><code>${part.replace(/^\w*\n/, "")}</code></pre>`
        : part
            .replace(/`([^`]+)`/g, '<code class="rounded bg-zinc-100 dark:bg-zinc-800 px-1 font-mono text-xs">$1</code>')
            .replace(/\n/g, "<br/>"),
    )
    .join("");
}

export function WorkspacePage({ authMe, apiBase, headers, onNavigate }: WorkspacePageProps) {
  const client = useMemo(() => workspaceClient({ apiBase, headers }), [apiBase, headers]);

  const [projects, setProjects] = useState<Project[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeProject, setActiveProject] = useState<string | null>(null);
  const [activeConv, setActiveConv] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [projectPanelMode, setProjectPanelMode] = useState<"closed" | "create" | "edit">("closed");
  const [projectNameDraft, setProjectNameDraft] = useState("");
  const [projectInstrDraft, setProjectInstrDraft] = useState("");
  const [renamingConvId, setRenamingConvId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [membersOpen, setMembersOpen] = useState(false);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [memberEmailDraft, setMemberEmailDraft] = useState("");
  const [memberRoleDraft, setMemberRoleDraft] = useState<"editor" | "viewer">("editor");
  const [memberError, setMemberError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const isMember = authMe.role === "member" || authMe.role === "admin";
  const selectedProject = useMemo(
    () => projects.find((p) => p.id === activeProject) ?? null,
    [projects, activeProject],
  );

  const loadProjects = useCallback(async () => {
    if (!isMember) return;
    const res = await client.listProjects();
    if (res.data) setProjects(res.data.projects);
  }, [client, isMember]);

  const loadMembers = useCallback(
    async (projectId: string) => {
      setMemberError(null);
      const res = await client.listProjectMembers(projectId);
      if (res.ok && res.data) {
        setMembers(res.data.members);
      } else {
        setMembers([]);
        setMemberError("Only project owners can view or manage members.");
      }
    },
    [client],
  );

  async function addMember() {
    if (!selectedProject || !memberEmailDraft.trim()) return;
    setMemberError(null);
    const res = await client.addProjectMember(
      selectedProject.id,
      memberEmailDraft.trim(),
      memberRoleDraft,
    );
    if (!res.ok) {
      setMemberError(res.data?.detail ?? "Could not add project member.");
      return;
    }
    setMemberEmailDraft("");
    await loadMembers(selectedProject.id);
  }

  async function changeMemberRole(userId: string, role: "editor" | "viewer") {
    if (!selectedProject) return;
    setMemberError(null);
    await client.updateProjectMemberRole(selectedProject.id, userId, role);
    await loadMembers(selectedProject.id);
  }

  async function removeMember(userId: string) {
    if (!selectedProject) return;
    setMemberError(null);
    await client.removeProjectMember(selectedProject.id, userId);
    await loadMembers(selectedProject.id);
  }

  const loadConversations = useCallback(
    async (projectId: string | null, q: string, archived: boolean) => {
      if (!isMember) return;
      const res = await client.listConversations({
        projectId: projectId ?? undefined,
        q: q.trim() || undefined,
        archived,
      });
      if (res.data) setConversations(res.data.conversations);
    },
    [client, isMember],
  );

  const loadMessages = useCallback(
    async (convId: string) => {
      const res = await client.listMessages(convId);
      if (res.data) setMessages(res.data.messages);
    },
    [client],
  );

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    void loadConversations(activeProject, searchQuery, showArchived);
  }, [activeProject, searchQuery, showArchived, loadConversations]);

  useEffect(() => {
    if (activeConv) void loadMessages(activeConv);
    else setMessages([]);
  }, [activeConv, loadMessages]);

  function openCreateProject() {
    setProjectNameDraft("");
    setProjectInstrDraft("");
    setProjectPanelMode((m) => (m === "create" ? "closed" : "create"));
  }

  function openEditProject() {
    if (!selectedProject) return;
    setProjectNameDraft(selectedProject.name);
    setProjectInstrDraft(selectedProject.instructions ?? "");
    setProjectPanelMode((m) => (m === "edit" ? "closed" : "edit"));
  }

  async function saveProjectPanel() {
    const name = projectNameDraft.trim();
    if (!name) return;
    const instructions = projectInstrDraft.trim() || null;
    if (projectPanelMode === "create") {
      const res = await client.createProject(name, instructions);
      if (res.data) {
        await loadProjects();
        setActiveProject(res.data.project.id);
        setProjectPanelMode("closed");
      } else {
        setError("Could not create project.");
      }
    } else if (projectPanelMode === "edit" && selectedProject) {
      const res = await client.updateProject(selectedProject.id, { name, instructions });
      if (res.data) {
        await loadProjects();
        setProjectPanelMode("closed");
      } else {
        setError("Could not update project.");
      }
    }
  }

  async function newConversation() {
    const res = await client.createConversation(activeConv ? null : activeProject);
    if (res.data) {
      setActiveConv(res.data.conversation.id);
      await loadConversations(activeProject, searchQuery, showArchived);
    } else setError("Could not start a conversation.");
  }

  async function submitRename(id: string) {
    const title = renameDraft.trim();
    setRenamingConvId(null);
    if (!title) return;
    await client.updateConversation(id, { title });
    await loadConversations(activeProject, searchQuery, showArchived);
  }

  async function toggleArchive(c: Conversation) {
    await client.updateConversation(c.id, { archived: !c.archivedAt });
    if (activeConv === c.id) setActiveConv(null);
    await loadConversations(activeProject, searchQuery, showArchived);
  }

  async function deleteConversation(id: string) {
    await client.deleteConversation(id);
    if (activeConv === id) setActiveConv(null);
    await loadConversations(activeProject, searchQuery, showArchived);
  }

  async function attachFile(file: File) {
    if (attachments.length >= 5) {
      setError("Up to 5 attachments per message.");
      return;
    }
    const text = await file.text();
    if (text.length > 40_000) {
      setError(`${file.name} is over the 40k character attachment limit.`);
      return;
    }
    setAttachments((prev) => [
      ...prev,
      { kind: "file", name: file.name, content: text, mediaType: file.type || "text/plain" },
    ]);
  }

  async function send() {
    if (!draft.trim() || streaming || !authMe.has_byok_key) return;
    let convId = activeConv;
    if (!convId) {
      const created = await client.createConversation(activeProject);
      if (!created.data) {
        setError("Could not start a conversation.");
        return;
      }
      convId = created.data.conversation.id;
      setActiveConv(convId);
    }
    const content = draft.trim();
    const toSend = attachments;
    setDraft("");
    setAttachments([]);
    setError(null);
    setStreaming(true);
    setStreamText("");
    setMessages((prev) => [
      ...prev,
      { id: -1, role: "user", content, model: null, costUsd: 0, status: "ok" },
    ]);
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const res = await client.sendMessage(convId, content, toSend, (t) => setStreamText((s) => s + t), ac.signal);
      if (!res.ok) setError(res.error ?? "Request failed.");
    } catch {
      // aborted by the user
    } finally {
      setStreaming(false);
      abortRef.current = null;
      setStreamText("");
      await loadMessages(convId);
      await loadConversations(activeProject, searchQuery, showArchived);
    }
  }

  async function retry() {
    if (!activeConv || streaming) return;
    setStreaming(true);
    setStreamText("");
    setError(null);
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const res = await client.retry(activeConv, (t) => setStreamText((s) => s + t), ac.signal);
      if (!res.ok) setError(res.error ?? "Retry failed.");
    } catch {
      // aborted
    } finally {
      setStreaming(false);
      abortRef.current = null;
      setStreamText("");
      await loadMessages(activeConv);
    }
  }

  if (!isMember) {
    return (
      <section className="rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400">
        The conversational workspace is available to signed-in members. Demo accounts stay
        temporary in the Playground.
      </section>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-[240px_1fr]">
      <aside className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={openCreateProject}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium hover:border-emerald-500/40 dark:border-zinc-700"
          >
            <FolderPlus className="h-3.5 w-3.5" /> New project
          </button>
          {selectedProject && (
            <>
              <button
                type="button"
                aria-label="Edit project instructions"
                onClick={openEditProject}
                className="inline-flex items-center justify-center rounded-lg border border-zinc-200 p-1.5 text-xs hover:border-emerald-500/40 dark:border-zinc-700"
              >
                <Settings2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Manage project members"
                onClick={() => {
                  const next = !membersOpen;
                  setMembersOpen(next);
                  if (next) void loadMembers(selectedProject.id);
                }}
                className="inline-flex items-center justify-center rounded-lg border border-zinc-200 p-1.5 text-xs hover:border-emerald-500/40 dark:border-zinc-700"
              >
                <Users className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>

        {membersOpen && selectedProject && (
          <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
              <span>Members · {selectedProject.name}</span>
              <button
                type="button"
                onClick={() => setMembersOpen(false)}
                className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                Close
              </button>
            </div>
            <div className="flex gap-1">
              <input
                type="email"
                aria-label="Member email"
                placeholder="teammate@example.com"
                value={memberEmailDraft}
                onChange={(e) => setMemberEmailDraft(e.target.value)}
                className="min-w-0 flex-1 rounded border border-zinc-200 bg-white px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
              />
              <select
                aria-label="Member role"
                value={memberRoleDraft}
                onChange={(e) => setMemberRoleDraft(e.target.value as "editor" | "viewer")}
                className="rounded border border-zinc-200 bg-white px-1.5 py-1 text-[11px] dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value="editor">editor</option>
                <option value="viewer">viewer</option>
              </select>
            </div>
            <button
              type="button"
              disabled={!memberEmailDraft.trim()}
              onClick={() => void addMember()}
              className="w-full rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              Add member
            </button>
            {memberError && (
              <p role="alert" className="text-[11px] text-red-600 dark:text-red-400">
                {memberError}
              </p>
            )}
            <ul className="space-y-1">
              {members.map((m) => (
                <li
                  key={m.user_id}
                  className="flex items-center justify-between gap-1 rounded bg-white px-2 py-1 text-[11px] dark:bg-zinc-900"
                >
                  <span className="truncate font-mono text-zinc-700 dark:text-zinc-300">
                    {m.user_id.slice(0, 8)}
                  </span>
                  {m.role === "owner" ? (
                    <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                      owner
                    </span>
                  ) : (
                    <div className="flex items-center gap-1">
                      <select
                        aria-label={`Role for ${m.user_id}`}
                        value={m.role}
                        onChange={(e) =>
                          void changeMemberRole(m.user_id, e.target.value as "editor" | "viewer")
                        }
                        className="rounded border border-zinc-200 bg-zinc-50 px-1 py-0.5 text-[10px] dark:border-zinc-700 dark:bg-zinc-950"
                      >
                        <option value="editor">editor</option>
                        <option value="viewer">viewer</option>
                      </select>
                      <button
                        type="button"
                        aria-label={`Remove ${m.user_id}`}
                        onClick={() => void removeMember(m.user_id)}
                        className="text-zinc-400 hover:text-red-500"
                      >
                        ×
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {projectPanelMode !== "closed" && (
          <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
            <input
              type="text"
              aria-label="Project name"
              placeholder="Project name"
              value={projectNameDraft}
              onChange={(e) => setProjectNameDraft(e.target.value)}
              className="w-full rounded border border-zinc-200 bg-white px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
            />
            <textarea
              rows={3}
              aria-label="Project instructions"
              placeholder="Reusable system instructions (optional)"
              value={projectInstrDraft}
              onChange={(e) => setProjectInstrDraft(e.target.value)}
              className="w-full resize-none rounded border border-zinc-200 bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setProjectPanelMode("closed")}
                className="rounded px-2 py-1 text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!projectNameDraft.trim()}
                onClick={() => void saveProjectPanel()}
                className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                Save project
              </button>
            </div>
          </div>
        )}

        <select
          aria-label="Project filter"
          value={activeProject ?? ""}
          onChange={(e) => {
            setActiveProject(e.target.value || null);
            setProjectPanelMode("closed");
            setMembersOpen(false);
          }}
          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
        >
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void newConversation()}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
        >
          <Plus className="h-3.5 w-3.5" /> New chat
        </button>

        <div className="space-y-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2 h-3.5 w-3.5 text-zinc-400" />
            <input
              type="search"
              aria-label="Search conversations"
              placeholder="Search threads..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1 pr-2 pl-7 text-xs dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 px-0.5 text-[11px] text-zinc-500">
            <input
              type="checkbox"
              aria-label="Show archived"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-zinc-300 dark:border-zinc-700"
            />
            Show archived
          </label>
        </div>

        <ul className="space-y-1">
          {conversations.map((c) => (
            <li key={c.id} className="group flex items-center gap-0.5">
              {renamingConvId === c.id ? (
                <input
                  type="text"
                  aria-label="Rename conversation"
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => void submitRename(c.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void submitRename(c.id);
                    if (e.key === "Escape") setRenamingConvId(null);
                  }}
                  className="flex-1 rounded border border-emerald-500/50 bg-zinc-50 px-2 py-1 text-xs dark:bg-zinc-950"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveConv(c.id)}
                  className={`flex-1 truncate rounded-md px-2 py-1.5 text-left text-xs ${
                    activeConv === c.id
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  {c.title}
                </button>
              )}
              <button
                type="button"
                aria-label={`Rename ${c.title}`}
                onClick={() => {
                  setRenamingConvId(c.id);
                  setRenameDraft(c.title);
                }}
                className="p-1 text-zinc-400 opacity-0 hover:text-emerald-500 focus:opacity-100 group-hover:opacity-100"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                aria-label={c.archivedAt ? `Unarchive ${c.title}` : `Archive ${c.title}`}
                onClick={() => void toggleArchive(c)}
                className="p-1 text-zinc-400 opacity-0 hover:text-amber-500 focus:opacity-100 group-hover:opacity-100"
              >
                {c.archivedAt ? (
                  <ArchiveRestore className="h-3 w-3" />
                ) : (
                  <Archive className="h-3 w-3" />
                )}
              </button>
              <button
                type="button"
                aria-label={`Delete ${c.title}`}
                onClick={() => void deleteConversation(c.id)}
                className="p-1 text-zinc-400 opacity-0 hover:text-red-500 focus:opacity-100 group-hover:opacity-100"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </li>
          ))}
          {conversations.length === 0 && (
            <li className="px-2 py-1.5 text-xs text-zinc-500">No conversations yet.</li>
          )}
        </ul>
      </aside>

      <section className="flex min-h-[520px] flex-col rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex-1 space-y-3 overflow-auto p-4">
          {messages.length === 0 && !streamText && (
            <p className="text-sm text-zinc-500">
              Start a conversation. Project instructions are applied automatically.
            </p>
          )}
          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-lg px-3 py-2 text-sm ${
                m.role === "user"
                  ? "ml-auto max-w-[85%] bg-emerald-600/10"
                  : "mr-auto max-w-[85%] bg-zinc-100 dark:bg-zinc-800"
              }`}
            >
              <div className="mb-1 text-[10px] uppercase tracking-wide text-zinc-500">
                {m.role}
                {m.status !== "ok" && ` · ${m.status}`}
              </div>
              {m.role === "assistant" ? (
                <div dangerouslySetInnerHTML={{ __html: renderMarkdownLite(m.content) }} />
              ) : (
                <div className="whitespace-pre-wrap break-words">{m.content}</div>
              )}
            </div>
          ))}
          {streaming && (
            <div className="mr-auto max-w-[85%] rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-800">
              <div className="mb-1 text-[10px] uppercase tracking-wide text-zinc-500">assistant</div>
              <div dangerouslySetInnerHTML={{ __html: renderMarkdownLite(streamText || "…") }} />
            </div>
          )}
        </div>

        {error && (
          <div role="alert" className="mx-4 mb-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </div>
        )}
        {!authMe.has_byok_key && (
          <div className="mx-4 mb-2 text-xs text-amber-700 dark:text-amber-300">
            Add a BYOK key first.{" "}
            <button type="button" onClick={() => onNavigate("byok")} className="underline">
              Go to BYOK &amp; Routing
            </button>
          </div>
        )}

        {attachments.length > 0 && (
          <ul className="mx-4 mb-2 flex flex-wrap gap-1.5">
            {attachments.map((a, i) => (
              <li key={`${a.name}-${i}`} className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 font-mono text-[11px] dark:bg-zinc-800">
                {a.name}
                <button
                  type="button"
                  aria-label={`Remove ${a.name}`}
                  onClick={() => setAttachments((prev) => prev.filter((_, j) => j !== i))}
                  className="text-zinc-400 hover:text-red-500"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
          <textarea
            rows={3}
            aria-label="Message"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void send();
              }
            }}
            placeholder="Message the workspace... (Ctrl/Cmd+Enter to send)"
            className="w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-sm dark:border-zinc-800 dark:bg-zinc-950"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs hover:border-emerald-500/40 dark:border-zinc-700">
              <FilePlus2 className="h-3.5 w-3.5" />
              Attach text file
              <input
                type="file"
                accept=".txt,.md,.json,.yaml,.yml,.ts,.tsx,.js,.py,.sql,.log,.csv"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void attachFile(f);
                  e.target.value = "";
                }}
              />
            </label>
            {streaming ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                <Square className="h-3.5 w-3.5" /> Stop
              </button>
            ) : (
              <button
                type="button"
                disabled={!draft.trim() || !authMe.has_byok_key}
                onClick={() => void send()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" /> Send
              </button>
            )}
            <button
              type="button"
              disabled={!activeConv || streaming}
              onClick={() => void retry()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:border-emerald-500/40 disabled:opacity-50 dark:border-zinc-700"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Retry
            </button>
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-zinc-500">
              <Archive className="h-3 w-3" /> Persisted for members · demo stays temporary
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}

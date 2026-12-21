import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkspacePage } from "../features/playground/WorkspacePage";

const memberAuth = {
  authenticated: true,
  user_id: "u1",
  email: "m@example.com",
  role: "member" as const,
  has_byok_key: true,
  key_prefix: "sk-or-v1-...1234",
};

const demoAuth = { ...memberAuth, role: "demo" as const, has_byok_key: false };
const headers = () => ({ "Content-Type": "application/json" });

function jsonRoute(input: RequestInfo | URL) {
  const url = String(input);
  if (url.endsWith("/api/projects")) return { projects: [] };
  if (url.includes("/api/conversations") && !url.includes("/messages"))
    return { conversations: [] };
  if (url.includes("/messages")) return { messages: [] };
  return {};
}

afterEach(() => vi.unstubAllGlobals());

describe("WorkspacePage", () => {
  it("tells demo visitors the workspace is member-only", () => {
    render(<WorkspacePage authMe={demoAuth} apiBase="" headers={headers} onNavigate={vi.fn()} />);
    expect(screen.getByText(/available to signed-in members/i)).toBeTruthy();
  });

  it("renders the thread sidebar and composer for members", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => new Response(JSON.stringify(jsonRoute(input)))),
    );
    render(<WorkspacePage authMe={memberAuth} apiBase="" headers={headers} onNavigate={vi.fn()} />);
    expect(await screen.findByText("New chat")).toBeTruthy();
    expect(screen.getByLabelText("Message")).toBeTruthy();
    expect(screen.getByText("No conversations yet.")).toBeTruthy();
  });

  it("warns members without a BYOK key and links to BYOK", () => {
    const onNavigate = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ projects: [] }))));
    render(
      <WorkspacePage
        authMe={{ ...memberAuth, has_byok_key: false }}
        apiBase=""
        headers={headers}
        onNavigate={onNavigate}
      />,
    );
    fireEvent.click(screen.getByText(/Go to BYOK/i));
    expect(onNavigate).toHaveBeenCalledWith("byok");
    expect(screen.getByRole("button", { name: /Send/i })).toBeDisabled();
  });

  it("shows attachments added from a text file", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => new Response(JSON.stringify(jsonRoute(input)))),
    );
    const { container } = render(
      <WorkspacePage authMe={memberAuth} apiBase="" headers={headers} onNavigate={vi.fn()} />,
    );
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["hello world"], "notes.txt", { type: "text/plain" });
    // jsdom's Blob lacks text(); browsers implement it.
    Object.defineProperty(file, "text", { value: async () => "hello world" });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(screen.getByText("notes.txt")).toBeTruthy());
  });

  it("creates and edits a project with reusable instructions inline", async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    let projectList: Array<{ id: string; name: string; instructions: string | null }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
        if (url.endsWith("/api/projects") && method === "POST") {
          const parsed = JSON.parse(String(init?.body)) as { name: string; instructions: string | null };
          const created = { id: "p1", name: parsed.name, instructions: parsed.instructions };
          projectList = [created];
          return new Response(JSON.stringify({ project: created }));
        }
        if (url.endsWith("/api/projects/p1") && method === "PATCH") {
          const parsed = JSON.parse(String(init?.body)) as { name?: string; instructions?: string | null };
          projectList = [{ id: "p1", name: parsed.name ?? "Infra", instructions: parsed.instructions ?? null }];
          return new Response(JSON.stringify({ project: projectList[0] }));
        }
        if (url.endsWith("/api/projects")) return new Response(JSON.stringify({ projects: projectList }));
        return new Response(JSON.stringify(jsonRoute(input)));
      }),
    );

    render(<WorkspacePage authMe={memberAuth} apiBase="" headers={headers} onNavigate={vi.fn()} />);
    fireEvent.click(await screen.findByText("New project"));
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Infra" } });
    fireEvent.change(screen.getByLabelText("Project instructions"), {
      target: { value: "Be concise." },
    });
    fireEvent.click(screen.getByText("Save project"));

    await waitFor(() => expect(screen.getByLabelText("Edit project instructions")).toBeTruthy());
    fireEvent.click(screen.getByLabelText("Edit project instructions"));
    fireEvent.change(screen.getByLabelText("Project instructions"), {
      target: { value: "Always cite files." },
    });
    fireEvent.click(screen.getByText("Save project"));

    await waitFor(() =>
      expect(calls.some((c) => c.method === "PATCH" && c.url.endsWith("/api/projects/p1"))).toBe(true),
    );
  });

  it("supports thread search, rename, and archive controls", async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const convs = [
      {
        id: "c1",
        projectId: null,
        title: "Initial thread",
        model: null,
        archivedAt: null,
        updatedAt: new Date().toISOString(),
      },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
        if (url.includes("/api/conversations/c1") && method === "PATCH") {
          const patch = JSON.parse(String(init?.body)) as { title?: string; archived?: boolean };
          if (patch.title) convs[0].title = patch.title;
          return new Response(JSON.stringify({ conversation: convs[0] }));
        }
        if (url.includes("/api/conversations") && !url.includes("/messages")) {
          return new Response(JSON.stringify({ conversations: convs }));
        }
        return new Response(JSON.stringify(jsonRoute(input)));
      }),
    );

    render(<WorkspacePage authMe={memberAuth} apiBase="" headers={headers} onNavigate={vi.fn()} />);
    expect(await screen.findByText("Initial thread")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Search conversations"), { target: { value: "init" } });
    await waitFor(() =>
      expect(calls.some((c) => c.url.includes("q=init"))).toBe(true),
    );

    fireEvent.click(screen.getByLabelText("Rename Initial thread"));
    const renameInput = screen.getByLabelText("Rename conversation");
    fireEvent.change(renameInput, { target: { value: "Renamed thread" } });
    fireEvent.keyDown(renameInput, { key: "Enter" });

    await waitFor(() => expect(screen.getByText("Renamed thread")).toBeTruthy());

    fireEvent.click(screen.getByLabelText("Archive Renamed thread"));
    await waitFor(() =>
      expect(calls.some((c) => c.method === "PATCH" && c.body?.includes('"archived":true'))).toBe(
        true,
      ),
    );
  });

  it("manages project members (list, add, change role, remove)", async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    let members: Array<{
      user_id: string;
      role: string;
      added_by: string | null;
      created_at: string;
    }> = [
      {
        user_id: "u1",
        role: "owner",
        added_by: null,
        created_at: new Date().toISOString(),
      },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
        if (url.endsWith("/api/projects")) {
          return new Response(
            JSON.stringify({ projects: [{ id: "p1", name: "Shared", instructions: null }] }),
          );
        }
        if (url.endsWith("/api/projects/p1/members") && method === "GET") {
          return new Response(JSON.stringify({ members }));
        }
        if (url.endsWith("/api/projects/p1/members") && method === "POST") {
          members = [
            ...members,
            {
              user_id: "u2",
              role: "editor",
              added_by: "u1",
              created_at: new Date().toISOString(),
            },
          ];
          return new Response(JSON.stringify({ member: { user_id: "u2", role: "editor" } }), {
            status: 201,
          });
        }
        if (url.endsWith("/api/projects/p1/members/u2") && method === "PATCH") {
          members = members.map((m) => (m.user_id === "u2" ? { ...m, role: "viewer" } : m));
          return new Response(JSON.stringify({ member: { user_id: "u2", role: "viewer" } }));
        }
        if (url.endsWith("/api/projects/p1/members/u2") && method === "DELETE") {
          members = members.filter((m) => m.user_id !== "u2");
          return new Response(JSON.stringify({ removed: "u2" }));
        }
        return new Response(JSON.stringify(jsonRoute(input)));
      }),
    );

    render(<WorkspacePage authMe={memberAuth} apiBase="" headers={headers} onNavigate={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Shared")).toBeTruthy());

    fireEvent.change(screen.getByLabelText("Project filter"), { target: { value: "p1" } });
    fireEvent.click(screen.getByLabelText("Manage project members"));

    expect(await screen.findByText("Members · Shared")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Member email"), {
      target: { value: "teammate@example.com" },
    });
    fireEvent.click(screen.getByText("Add member"));

    expect(await screen.findByLabelText("Role for u2")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Role for u2"), { target: { value: "viewer" } });
    await waitFor(() =>
      expect(calls.some((c) => c.method === "PATCH" && c.url.endsWith("/members/u2"))).toBe(true),
    );

    fireEvent.click(screen.getByLabelText("Remove u2"));
    await waitFor(() =>
      expect(calls.some((c) => c.method === "DELETE" && c.url.endsWith("/members/u2"))).toBe(true),
    );
  });
});

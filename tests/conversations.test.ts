import { beforeEach, describe, expect, it } from "bun:test";
import {
  ConversationNotFoundError,
  InMemoryRepository,
  ProjectNotFoundError,
} from "../src/db/repository";

describe("InMemoryRepository conversational workspace", () => {
  let repo: InMemoryRepository;
  const userA = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
  const userB = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

  beforeEach(() => {
    repo = new InMemoryRepository();
  });

  it("isolates projects and conversations per user", async () => {
    const proj = await repo.createProject(userA, "Alpha");
    await expect(repo.listProjects(userB)).resolves.toEqual([]);
    await expect(repo.updateProject(userB, proj.id, { name: "hijack" })).resolves.toBeNull();
    await expect(repo.deleteProject(userB, proj.id)).resolves.toBe(false);

    const conv = await repo.createConversation(userA, { projectId: proj.id });
    await expect(repo.getConversation(userB, conv.id)).resolves.toBeNull();
    await expect(repo.listConversations(userB)).resolves.toEqual([]);
  });

  it("rejects a foreign project id with ProjectNotFoundError", async () => {
    const proj = await repo.createProject(userA, "Alpha");
    await expect(repo.createConversation(userB, { projectId: proj.id })).rejects.toBeInstanceOf(
      ProjectNotFoundError,
    );
  });

  it("rejects appending to a foreign conversation", async () => {
    const conv = await repo.createConversation(userA);
    await expect(
      repo.appendMessage(userB, conv.id, {
        role: "user",
        content: "hi",
        model: null,
        promptTokens: 0,
        completionTokens: 0,
        cachedTokens: 0,
        costUsd: 0,
        generationId: null,
        status: "ok",
      }),
    ).rejects.toBeInstanceOf(ConversationNotFoundError);
  });

  it("paginates messages with a cursor", async () => {
    const conv = await repo.createConversation(userA);
    for (let i = 0; i < 5; i++) {
      await repo.appendMessage(userA, conv.id, {
        role: i % 2 === 0 ? "user" : "assistant",
        content: `m${i}`,
        model: null,
        promptTokens: 1,
        completionTokens: 1,
        cachedTokens: 0,
        costUsd: 0.001,
        generationId: null,
        status: "ok",
      });
    }
    const first = await repo.listMessages(userA, conv.id, { limit: 3 });
    expect(first.messages.map((m) => m.content)).toEqual(["m0", "m1", "m2"]);
    expect(first.nextCursor).not.toBeNull();
    const second = await repo.listMessages(userA, conv.id, {
      limit: 3,
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.messages.map((m) => m.content)).toEqual(["m3", "m4"]);
    expect(second.nextCursor).toBeNull();
  });

  it("searches only the caller's messages", async () => {
    const convA = await repo.createConversation(userA);
    const convB = await repo.createConversation(userB);
    const base = {
      model: null,
      promptTokens: 0,
      completionTokens: 0,
      cachedTokens: 0,
      costUsd: 0,
      generationId: null,
      status: "ok" as const,
    };
    await repo.appendMessage(userA, convA.id, { ...base, role: "user", content: "ERR_42 in parser" });
    await repo.appendMessage(userB, convB.id, { ...base, role: "user", content: "ERR_42 in worker" });
    const hits = await repo.searchMessages(userA, "ERR_42");
    expect(hits).toHaveLength(1);
    expect(hits[0].content).toContain("parser");
  });

  it("archive filter separates active from archived threads", async () => {
    const conv = await repo.createConversation(userA);
    await repo.updateConversation(userA, conv.id, { archived: true });
    await expect(repo.listConversations(userA)).resolves.toEqual([]);
    const archived = await repo.listConversations(userA, { archived: true });
    expect(archived.map((c) => c.id)).toEqual([conv.id]);
  });

  it("deleting a project detaches its conversations instead of deleting them", async () => {
    const proj = await repo.createProject(userA, "Alpha");
    const conv = await repo.createConversation(userA, { projectId: proj.id });
    await repo.deleteProject(userA, proj.id);
    const after = await repo.getConversation(userA, conv.id);
    expect(after?.projectId).toBeNull();
  });
});

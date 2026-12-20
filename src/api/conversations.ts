import { zValidator } from "@hono/zod-validator";
import type { Hono } from "hono";
import { z } from "zod";
import type { AppConfig } from "../config";
import {
  ConversationNotFoundError,
  ProjectNotFoundError,
  type CloudRepository,
  type ConversationMessageRecord,
} from "../db/repository";
import type { AuthenticatedActor } from "../security/auth";
import { decryptApiKey } from "../security/crypto";
import { redactMessages } from "../security/secretGuard";
import {
  estimateRequestCostUsd,
  parseUsageMetrics,
  parseUsageMetricsExact,
  PricingPolicyError,
  type ModelPricing,
  type PricingPolicy,
} from "./pricing";
import { extractRawJsonCostLiteral, type Usd6 } from "./money";

type ConversationEnv = { Variables: { actor: AuthenticatedActor } };

const ProjectCreateSchema = z.object({
  name: z.string().min(1).max(200),
  instructions: z.string().max(16_000).nullable().optional(),
});

const ProjectPatchSchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    instructions: z.string().max(16_000).nullable().optional(),
  })
  .refine((v) => v.name !== undefined || v.instructions !== undefined, {
    message: "Provide at least one field to update.",
  });

const ConversationCreateSchema = z.object({
  project_id: z.string().uuid().nullable().optional(),
  title: z.string().min(1).max(200).optional(),
  model: z.string().min(1).max(200).nullable().optional(),
});

const ConversationPatchSchema = z
  .object({
    title: z.string().min(1).max(200).optional(),
    project_id: z.string().uuid().nullable().optional(),
    archived: z.boolean().optional(),
    model: z.string().min(1).max(200).nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Provide at least one field to update.",
  });

const AttachmentSchema = z.object({
  kind: z.enum(["file"]), // images are deferred to v0.2.3
  name: z.string().min(1).max(200),
  mediaType: z.string().min(1).max(100).default("text/plain"),
  content: z.string().min(1).max(40_000),
});

const MessageCreateSchema = z.object({
  content: z.string().min(1).max(64_000),
  model: z.string().min(1).max(200).optional(),
  stream: z.boolean().default(true),
  max_tokens: z.number().int().min(1).max(128_000).optional(),
  attachments: z.array(AttachmentSchema).max(5).optional(),
});

const MAX_ATTACHMENT_CHARS = 100_000;

function attachmentBlocks(attachments: z.infer<typeof AttachmentSchema>[] | undefined): string {
  if (!attachments?.length) return "";
  let total = 0;
  const parts: string[] = [];
  for (const a of attachments) {
    total += a.content.length;
    if (total > MAX_ATTACHMENT_CHARS) throw new Error("Attachments exceed the total size limit.");
    parts.push(`\n\n<attachment name="${a.name}" type="${a.mediaType}">\n${a.content}\n</attachment>`);
  }
  return parts.join("");
}

const CursorQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const ListConversationsQuery = CursorQuery.extend({
  project_id: z.string().uuid().optional(),
  archived: z.enum(["true", "false"]).optional(),
});

const SearchQuery = z.object({
  q: z.string().min(1).max(200),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

function isDemo(actor: AuthenticatedActor): boolean {
  return actor.role === "demo";
}

function isMember(actor: AuthenticatedActor): actor is AuthenticatedActor & { userId: string } {
  return actor.isAuthenticated && actor.userId !== null && actor.role !== "demo";
}

export function registerConversationRoutes(
  app: Hono<ConversationEnv>,
  deps: {
    repo: CloudRepository;
    config: AppConfig;
    fetchImpl: typeof fetch;
    reservationTtlMs: number;
    heartbeatIntervalMs: number;
    upstreamTimeoutMs: number;
    pricing: {
      catalog?: Readonly<Record<string, ModelPricing>>;
      policy?: Partial<PricingPolicy>;
    };
  },
): void {
  const { repo, config } = deps;
  const fetchFn = deps.fetchImpl;

  // ---------- Projects ----------
  app.get("/api/projects", async (c) => {
    const actor = c.get("actor");
    if (!isMember(actor)) return c.json({ projects: [] });
    const projects = await repo.listProjects(actor.userId);
    return c.json({ projects });
  });

  app.post("/api/projects", zValidator("json", ProjectCreateSchema), async (c) => {
    const actor = c.get("actor");
    if (isDemo(actor)) return c.json({ detail: "Demo accounts are view-only." }, 403);
    if (!isMember(actor)) return c.json({ detail: "Sign in required." }, 401);
    const body = c.req.valid("json");
    const project = await repo.createProject(actor.userId, body.name, body.instructions ?? null);
    return c.json({ project }, 201);
  });

  app.patch("/api/projects/:id", zValidator("json", ProjectPatchSchema), async (c) => {
    const actor = c.get("actor");
    if (isDemo(actor)) return c.json({ detail: "Demo accounts are view-only." }, 403);
    if (!isMember(actor)) return c.json({ detail: "Sign in required." }, 401);
    const body = c.req.valid("json");
    const project = await repo.updateProject(actor.userId, c.req.param("id"), body);
    if (!project) return c.json({ detail: "Project not found." }, 404);
    return c.json({ project });
  });

  app.delete("/api/projects/:id", async (c) => {
    const actor = c.get("actor");
    if (isDemo(actor)) return c.json({ detail: "Demo accounts are view-only." }, 403);
    if (!isMember(actor)) return c.json({ detail: "Sign in required." }, 401);
    const deleted = await repo.deleteProject(actor.userId, c.req.param("id"));
    if (!deleted) return c.json({ detail: "Project not found." }, 404);
    return c.json({ deleted: true });
  });

  // ---------- Conversations ----------
  app.get("/api/conversations", zValidator("query", ListConversationsQuery), async (c) => {
    const actor = c.get("actor");
    if (!isMember(actor)) return c.json({ conversations: [] });
    const q = c.req.valid("query");
    const conversations = await repo.listConversations(actor.userId, {
      projectId: q.project_id,
      archived: q.archived === "true",
      limit: q.limit,
      cursor: q.cursor,
    });
    return c.json({ conversations });
  });

  app.get("/api/conversations/search", zValidator("query", SearchQuery), async (c) => {
    const actor = c.get("actor");
    if (!isMember(actor)) return c.json({ messages: [] });
    const q = c.req.valid("query");
    const messages = await repo.searchMessages(actor.userId, q.q, q.limit);
    return c.json({ messages });
  });

  app.post("/api/conversations", zValidator("json", ConversationCreateSchema), async (c) => {
    const actor = c.get("actor");
    if (isDemo(actor)) return c.json({ detail: "Demo accounts are view-only." }, 403);
    if (!isMember(actor)) return c.json({ detail: "Sign in required." }, 401);
    const body = c.req.valid("json");
    try {
      const conversation = await repo.createConversation(actor.userId, {
        projectId: body.project_id ?? null,
        title: body.title,
        model: body.model ?? null,
      });
      return c.json({ conversation }, 201);
    } catch (err) {
      if (err instanceof ProjectNotFoundError) return c.json({ detail: "Project not found." }, 404);
      throw err;
    }
  });

  app.get("/api/conversations/:id", async (c) => {
    const actor = c.get("actor");
    if (!isMember(actor)) return c.json({ detail: "Conversation not found." }, 404);
    const conversation = await repo.getConversation(actor.userId, c.req.param("id"));
    if (!conversation) return c.json({ detail: "Conversation not found." }, 404);
    return c.json({ conversation });
  });

  app.patch("/api/conversations/:id", zValidator("json", ConversationPatchSchema), async (c) => {
    const actor = c.get("actor");
    if (isDemo(actor)) return c.json({ detail: "Demo accounts are view-only." }, 403);
    if (!isMember(actor)) return c.json({ detail: "Sign in required." }, 401);
    const body = c.req.valid("json");
    try {
      const conversation = await repo.updateConversation(actor.userId, c.req.param("id"), {
        title: body.title,
        projectId: body.project_id,
        archived: body.archived,
        model: body.model,
      });
      if (!conversation) return c.json({ detail: "Conversation not found." }, 404);
      return c.json({ conversation });
    } catch (err) {
      if (err instanceof ProjectNotFoundError) return c.json({ detail: "Project not found." }, 404);
      throw err;
    }
  });

  app.delete("/api/conversations/:id", async (c) => {
    const actor = c.get("actor");
    if (isDemo(actor)) return c.json({ detail: "Demo accounts are view-only." }, 403);
    if (!isMember(actor)) return c.json({ detail: "Sign in required." }, 401);
    const deleted = await repo.deleteConversation(actor.userId, c.req.param("id"));
    if (!deleted) return c.json({ detail: "Conversation not found." }, 404);
    return c.json({ deleted: true });
  });

  app.get(
    "/api/conversations/:id/messages",
    zValidator("query", CursorQuery),
    async (c) => {
      const actor = c.get("actor");
      if (!isMember(actor)) return c.json({ messages: [], nextCursor: null });
      const q = c.req.valid("query");
      const conv = await repo.getConversation(actor.userId, c.req.param("id"));
      if (!conv) return c.json({ detail: "Conversation not found." }, 404);
      const page = await repo.listMessages(actor.userId, conv.id, {
        cursor: q.cursor ? Number(q.cursor) : undefined,
        limit: q.limit,
      });
      return c.json(page);
    },
  );

  // ---------- Streaming message POST ----------
type TurnInput = {
  request: { param: (name: string) => string };
  actor: AuthenticatedActor;
  body: z.infer<typeof MessageCreateSchema>;
  retry: boolean;
};

async function runConversationTurn(
  repo: CloudRepository,
  config: AppConfig,
  deps: {
    fetchImpl: typeof fetch;
    reservationTtlMs: number;
    heartbeatIntervalMs: number;
    upstreamTimeoutMs: number;
    pricing: {
      catalog?: Readonly<Record<string, ModelPricing>>;
      policy?: Partial<PricingPolicy>;
    };
  },
  fetchFn: typeof fetch,
  input: TurnInput,
): Promise<Response> {
  const { actor, body } = input;
  const userId = actor.userId as string;
  const conv = await repo.getConversation(userId, input.request.param("id"));
  if (!conv) return Response.json({ detail: "Conversation not found." }, { status: 404 });

  const keyRec = await repo.getUserKey(userId);
  if (!keyRec) {
    return Response.json(
      { detail: "No BYOK OpenRouter key configured. Add one in Settings -> API Keys." },
      { status: 402 },
    );
  }
  const upstreamKey = decryptApiKey(
    keyRec.nonce,
    keyRec.ciphertext,
    config.orpMasterKey,
    userId,
  );

  const project = conv.projectId
    ? (await repo.listProjects(userId)).find((p) => p.id === conv.projectId) ?? null
    : null;
  const history = await repo.listMessages(userId, conv.id, { limit: 200 });
  let historyMsgs = history.messages;
  if (input.retry) {
    // Retry: the last user turn is already persisted and the failed assistant
    // reply must not feed back into the new attempt.
    while (historyMsgs.length && historyMsgs[historyMsgs.length - 1].role === "assistant") {
      historyMsgs = historyMsgs.slice(0, -1);
    }
  }
  let attachmentText = "";
  try {
    attachmentText = attachmentBlocks(body.attachments);
  } catch (err) {
    return Response.json({ detail: (err as Error).message }, { status: 400 });
  }
  const thread = [
    ...(project?.instructions ? [{ role: "system", content: project.instructions }] : []),
    ...historyMsgs.map((m) => ({ role: m.role, content: m.content })),
    ...(input.retry ? [] : [{ role: "user", content: body.content + attachmentText }]),
  ];

  const { messages: cleanMessages, redactions } = redactMessages(
    thread as Array<Record<string, unknown>>,
  );
  const model = body.model ?? conv.model ?? "openrouter/auto";

  let estimate;
  try {
    estimate = estimateRequestCostUsd({
      model,
      messages: cleanMessages,
      maxTokens: body.max_tokens,
      isDemo: false,
      catalog: deps.pricing.catalog,
      policy: deps.pricing.policy,
    });
  } catch (err) {
    if (err instanceof PricingPolicyError) return Response.json({ detail: err.message }, { status: 400 });
    throw err;
  }

  const reservation = await repo.reserveUserBudget(
    userId,
    Number(estimate.estimatedUsd),
    deps.reservationTtlMs,
  );
  if (!reservation.allowed) {
    return Response.json({ detail: "Monthly spend cap reached for your account." }, { status: 402 });
  }
  let reservationId: string | null = reservation.reservationId;

  const savedUser = input.retry
    ? null
    : await repo.appendMessage(userId, conv.id, {
        role: "user",
        content: body.content,
        model,
        promptTokens: 0,
        completionTokens: 0,
        cachedTokens: 0,
        costUsd: 0,
        generationId: null,
        status: "ok",
      });

  const upstreamBody: Record<string, unknown> = {
    model,
    messages: cleanMessages,
    stream: body.stream,
  };
  if (body.max_tokens) upstreamBody.max_tokens = body.max_tokens;
  if (body.stream) upstreamBody.stream_options = { include_usage: true };

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), deps.upstreamTimeoutMs);
  let upstreamRes: Response;
  try {
    upstreamRes = await fetchFn(
      `${config.openrouterBaseUrl.replace(/\/$/, "")}/chat/completions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${upstreamKey}` },
        body: JSON.stringify(upstreamBody),
        ...(body.stream ? {} : { signal: abort.signal }),
      },
    );
  } catch (err) {
    await repo.releaseUserBudget(userId, reservationId!, "upstream_fetch_error").catch(() => {});
    return Response.json(
      { detail: err instanceof Error ? err.message : "Upstream request failed." },
      { status: 502 },
    );
  } finally {
    clearTimeout(timer);
  }

  const release = async (reason: string) => {
    if (!reservationId) return;
    const id = reservationId;
    reservationId = null;
    await repo.releaseUserBudget(userId, id, reason).catch(() => {});
  };
  const reconcile = async (cost: number) => {
    if (!reservationId) return;
    const id = reservationId;
    reservationId = null;
    try {
      await repo.reconcileUserBudget(userId, id, cost);
    } catch {
      await repo.markUserBudgetUnknownCost(userId, id, "reconcile_failed").catch(() => {});
    }
  };
  const unknown = async (reason: string) => {
    if (!reservationId) return;
    const id = reservationId;
    reservationId = null;
    await repo.markUserBudgetUnknownCost(userId, id, reason).catch(() => {});
  };

  if (!upstreamRes.ok) {
    await release(`upstream_http_${upstreamRes.status}`);
    const errText = await upstreamRes.text();
    return Response.json({ detail: errText }, { status: upstreamRes.status });
  }

  if (!body.stream) {
    const raw = await upstreamRes.text();
    const data = JSON.parse(raw) as {
      id?: string;
      model?: string;
      usage?: Record<string, unknown>;
      choices?: Array<{ message?: { content?: string } }>;
    };
    const parsedExact = parseUsageMetricsExact(
      data.usage ?? {},
      extractRawJsonCostLiteral(raw),
    );
    const assistantText = data.choices?.[0]?.message?.content ?? "";
    const savedAssistant = await repo.appendMessage(userId, conv.id, {
      role: "assistant",
      content: assistantText,
      model: data.model ?? model,
      promptTokens: parsedExact.promptTokens ?? 0,
      completionTokens: parsedExact.completionTokens ?? 0,
      cachedTokens: parsedExact.cachedTokens,
      costUsd: parsedExact.costUsd ? Number(parsedExact.costUsd) : 0,
      generationId: data.id ?? null,
      status: "ok",
    });
    if (parsedExact.hasExplicitCost && parsedExact.costUsd !== null) {
      await reconcile(Number(parsedExact.costUsd));
    } else {
      await unknown("missing_usage_metadata");
    }
    return Response.json({ userMessage: savedUser, assistantMessage: savedAssistant });
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let genId: string | null = null;
  let streamModel = model;
  let promptTokens = 0;
  let completionTokens = 0;
  let cachedTokens = 0;
  let exactCost: Usd6 | null = null;
  let hasCost = false;
  let assistantText = "";
  let finalized = false;
  let heartbeatFailures = 0;
  let heartbeatInFlight = false;

  const heartbeat =
    deps.heartbeatIntervalMs > 0
      ? setInterval(() => {
          if (!reservationId || heartbeatInFlight) return;
          heartbeatInFlight = true;
          void repo
            .extendUserBudgetReservation(userId, reservationId, deps.reservationTtlMs)
            .then((ok) => {
              if (!ok) heartbeatFailures += 1;
            })
            .catch(() => {
              heartbeatFailures += 1;
            })
            .finally(() => {
              heartbeatInFlight = false;
            });
        }, deps.heartbeatIntervalMs)
      : null;

  const finalize = async (status: "ok" | "aborted" | "error") => {
    if (finalized) return;
    finalized = true;
    if (heartbeat) clearInterval(heartbeat);
    await repo
      .logRequest({
        userId,
        ipHash: actor.ipHash,
        generationId: genId,
        model: streamModel,
        profile: "cloud/conversation",
        promptTokens,
        completionTokens,
        cachedTokens,
        costUsd: exactCost !== null ? Number(exactCost) : 0,
        status: status === "ok" && !hasCost ? "unknown_cost" : status,
      })
      .catch(() => {});
    await repo
      .appendMessage(userId, conv.id, {
        role: "assistant",
        content: assistantText,
        model: streamModel,
        promptTokens,
        completionTokens,
        cachedTokens,
        costUsd: exactCost !== null ? Number(exactCost) : 0,
        generationId: genId,
        status: status === "ok" ? "ok" : status === "aborted" ? "aborted" : "error",
      })
      .catch(() => {});
    if (hasCost && exactCost !== null) {
      await reconcile(Number(exactCost));
    } else if (status === "ok" || assistantText.length > 0) {
      await unknown(
        heartbeatFailures > 0 ? "missing_usage_metadata_heartbeat_failed" : "missing_usage_metadata",
      );
    } else {
      await release(`stream_${status}_no_output`);
    }
  };

  const parseLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const raw = trimmed.slice(5).trim();
    if (!raw || raw === "[DONE]") return;
    try {
      const chunk = JSON.parse(raw) as {
        id?: string;
        model?: string;
        choices?: Array<{ delta?: { content?: string } }>;
        usage?: Record<string, unknown>;
      };
      if (chunk.id) genId = chunk.id;
      if (chunk.model) streamModel = chunk.model;
      for (const choice of chunk.choices ?? []) {
        if (choice.delta?.content) assistantText += choice.delta.content;
      }
      if (chunk.usage) {
        const exact = parseUsageMetricsExact(chunk.usage, extractRawJsonCostLiteral(raw));
        const parsed = parseUsageMetrics(chunk.usage);
        promptTokens = Math.max(promptTokens, parsed.promptTokens);
        completionTokens = Math.max(completionTokens, parsed.completionTokens);
        cachedTokens = Math.max(cachedTokens, parsed.cachedTokens);
        if (exact.hasExplicitCost && exact.costUsd !== null) {
          hasCost = true;
          exactCost = exact.costUsd;
        }
      }
    } catch {
      // partial or non-JSON line
    }
  };

  const reader = upstreamRes.body!.getReader();
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (cancelled) return;
        if (done) {
          if (buffer) parseLine(buffer);
          await finalize("ok");
          controller.close();
          return;
        }
        controller.enqueue(value);
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) parseLine(line);
      } catch (err) {
        if (cancelled) return;
        if (buffer) parseLine(buffer);
        await finalize("error");
        controller.error(err);
      }
    },
    async cancel() {
      cancelled = true;
      if (buffer) parseLine(buffer);
      await reader.cancel().catch(() => {});
      await finalize("aborted");
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Orp-Redactions": String(redactions),
      "X-Orp-User-Message-Id": String(savedUser?.id ?? ""),
    },
  });
}

  // ---------- Streaming message POST ----------
  app.post(
    "/api/conversations/:id/messages",
    zValidator("json", MessageCreateSchema),
    async (c) => {
      const actor = c.get("actor");
      if (isDemo(actor)) return c.json({ detail: "Demo accounts are view-only." }, 403);
      if (!isMember(actor)) return c.json({ detail: "Sign in required." }, 401);
      return runConversationTurn(repo, config, deps, fetchFn, {
        request: c.req,
        actor,
        body: c.req.valid("json"),
        retry: false,
      });
    },
  );

  app.post("/api/conversations/:id/messages/retry", async (c) => {
    const actor = c.get("actor");
    if (isDemo(actor)) return c.json({ detail: "Demo accounts are view-only." }, 403);
    if (!isMember(actor)) return c.json({ detail: "Sign in required." }, 401);
    const conv = await repo.getConversation(actor.userId, c.req.param("id"));
    if (!conv) return c.json({ detail: "Conversation not found." }, 404);
    const page = await repo.listMessages(actor.userId, conv.id, { limit: 200 });
    const lastUser = [...page.messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return c.json({ detail: "No user turn to retry." }, 400);
    return runConversationTurn(repo, config, deps, fetchFn, {
      request: c.req,
      actor,
      body: { content: lastUser.content, model: lastUser.model ?? undefined, stream: true },
      retry: true,
    });
  });

}

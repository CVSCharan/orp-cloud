import type { Context } from "hono";
import { APP_VERSION } from "../version";
import type { CloudRepository } from "../db/repository";
import type { AuthenticatedActor } from "../security/auth";
import { validateGitHubRepoUrl } from "../worker/gitSandbox";

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const MCP_TOOLS = [
  {
    name: "get_spend",
    description: "Get the authenticated user's current monthly spend, monthly cap, and recent requests.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "queue_cloud_job",
    description: "Queue an isolated Cloud Runner job on a GitHub repository (review or turbo mode).",
    inputSchema: {
      type: "object",
      properties: {
        repo_url: { type: "string", description: "HTTPS GitHub repo URL (https://github.com/owner/repo)" },
        branch: { type: "string", description: "Target git branch (default: main)" },
        mode: { type: "string", enum: ["review", "turbo"], description: "review pauses for approval; turbo auto-completes" },
        prompt: { type: "string", description: "Task instructions for the Cloud Runner" },
      },
      required: ["repo_url", "prompt"],
      additionalProperties: false,
    },
  },
  {
    name: "get_job_status",
    description: "Fetch the current status, diff summary, and PR URL for a Cloud Runner job.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string", description: "UUID of the cloud job" },
      },
      required: ["job_id"],
      additionalProperties: false,
    },
  },
  {
    name: "approve_job",
    description: "Approve an awaiting_review Cloud Runner job and mark it completed.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string", description: "UUID of the cloud job awaiting review" },
      },
      required: ["job_id"],
      additionalProperties: false,
    },
  },
] as const;

function rpcResult(id: string | number | null | undefined, result: unknown) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

function rpcError(id: string | number | null | undefined, code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function textResult(data: unknown) {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
  };
}

/** Handle JSON-RPC 2.0 MCP requests over HTTP (`POST /mcp`). */
export async function handleMcpRequest(
  c: Context,
  deps: { repo: CloudRepository; actor: AuthenticatedActor },
) {
  const { repo, actor } = deps;
  let body: JsonRpcRequest;
  try {
    body = (await c.req.json()) as JsonRpcRequest;
  } catch {
    return c.json(rpcError(null, -32700, "Parse error: invalid JSON"), 400);
  }

  if (body.jsonrpc !== "2.0" || typeof body.method !== "string") {
    return c.json(rpcError(body.id, -32600, "Invalid Request"), 400);
  }

  const { id, method, params } = body;

  if (method === "initialize") {
    return c.json(
      rpcResult(id, {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "orp-cloud-mcp", version: APP_VERSION },
      }),
    );
  }

  if (method === "notifications/initialized") {
    return c.body(null, 204);
  }

  if (method === "tools/list") {
    return c.json(rpcResult(id, { tools: MCP_TOOLS }));
  }

  if (method === "tools/call") {
    const toolName = typeof params?.name === "string" ? params.name : "";
    const args = (params?.arguments && typeof params.arguments === "object"
      ? params.arguments
      : {}) as Record<string, unknown>;

    if (!actor.userId) {
      return c.json(rpcError(id, -32001, "Authenticated user required."), 401);
    }

    if (toolName === "get_spend") {
      if (actor.role === "demo") {
        return c.json(rpcResult(id, textResult({ monthly_spend_usd: 0, monthly_cap_usd: 0, role: "demo" })));
      }
      const user = await repo.getUser(actor.userId);
      const spend = await repo.getUserMonthlySpendUsd(actor.userId);
      const recent = await repo.listUserRequests(actor.userId, 10);
      return c.json(
        rpcResult(
          id,
          textResult({
            monthly_spend_usd: Number(spend.toFixed(6)),
            monthly_cap_usd: user?.monthlyCapUsd ?? 15,
            recent_requests: recent.map((r) => ({
              model: r.model,
              total_tokens: r.promptTokens + r.completionTokens,
              cost_usd: r.costUsd,
              status: r.status,
            })),
          }),
        ),
      );
    }

    if (toolName === "queue_cloud_job") {
      if (actor.role === "demo") {
        return c.json(rpcError(id, -32003, "Demo account is view-only. Sign in with GitHub (BYOK) to queue jobs."), 403);
      }
      const repoUrl = typeof args.repo_url === "string" ? args.repo_url.trim() : "";
      const prompt = typeof args.prompt === "string" ? args.prompt.trim() : "";
      const branch = typeof args.branch === "string" && args.branch.trim() ? args.branch.trim() : "main";
      const mode = args.mode === "turbo" ? "turbo" : "review";
      if (!repoUrl || prompt.length < 4) {
        return c.json(rpcError(id, -32602, "repo_url and prompt (>=4 chars) are required."), 400);
      }
      try {
        validateGitHubRepoUrl(repoUrl);
      } catch (err) {
        return c.json(rpcError(id, -32602, (err as Error).message), 400);
      }
      const job = await repo.createJob(actor.userId, repoUrl, branch, mode, prompt);
      return c.json(
        rpcResult(
          id,
          textResult({
            id: job.id,
            status: job.status,
            mode: job.mode,
            repo_url: job.repoUrl,
            branch: job.branch,
          }),
        ),
      );
    }

    if (toolName === "get_job_status") {
      const jobId = typeof args.job_id === "string" ? args.job_id.trim() : "";
      if (!jobId) {
        return c.json(rpcError(id, -32602, "job_id is required."), 400);
      }
      const job = await repo.getJob(actor.userId, jobId);
      if (!job) {
        return c.json(rpcError(id, -32004, "Job not found."), 404);
      }
      return c.json(
        rpcResult(
          id,
          textResult({
            id: job.id,
            status: job.status,
            mode: job.mode,
            diff_summary: job.diffSummary,
            pr_url: job.prUrl,
            error_message: job.errorMessage,
          }),
        ),
      );
    }

    if (toolName === "approve_job") {
      if (actor.role === "demo") {
        return c.json(rpcError(id, -32003, "Demo account is view-only."), 403);
      }
      const jobId = typeof args.job_id === "string" ? args.job_id.trim() : "";
      if (!jobId) {
        return c.json(rpcError(id, -32602, "job_id is required."), 400);
      }
      const existing = await repo.getJob(actor.userId, jobId);
      if (!existing || existing.status !== "awaiting_review") {
        return c.json(rpcError(id, -32004, "Job not found or not awaiting_review."), 404);
      }
      const job = await repo.updateJob(jobId, {
        status: "completed",
        diffSummary: existing.diffSummary,
        prUrl: existing.prUrl,
      });
      if (!job) {
        return c.json(rpcError(id, -32004, "Job not found."), 404);
      }
      return c.json(
        rpcResult(
          id,
          textResult({
            id: job.id,
            status: job.status,
            pr_url: job.prUrl,
          }),
        ),
      );
    }

    return c.json(rpcError(id, -32601, `Unknown tool: ${toolName}`), 404);
  }

  return c.json(rpcError(id, -32601, `Method not found: ${method}`), 404);
}

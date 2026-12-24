import { APP_VERSION } from "../version";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildOpenApiSpec(serverUrl: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "CVSTHRA Cloud Control Plane API",
      version: APP_VERSION,
      description:
        "Multi-tenant BYOK OpenRouter FinOps gateway, outbound secret firewall, and isolated Cloud Runner control plane.",
      license: {
        name: "MIT",
        url: "https://github.com/CVSCharan/orp-cloud/blob/main/LICENSE",
      },
    },
    servers: [{ url: serverUrl, description: "CVSTHRA Cloud API" }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "HS256 JWT issued by /api/auth/github/callback or /api/auth/demo-login.",
        },
      },
    },
    paths: {
      "/health": {
        get: {
          summary: "Service & database health",
          tags: ["System"],
          responses: {
            "200": { description: "Health status with live Neon Postgres ping" },
          },
        },
      },
      "/api/auth/demo-login": {
        post: {
          summary: "Issue short-lived view-only Demo User JWT",
          tags: ["Auth"],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    device_id: { type: "string", minLength: 8 },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "Returns 1h role=demo JWT" },
            "403": { description: "Turnstile verification failed" },
          },
        },
      },
      "/api/auth/me": {
        get: {
          summary: "Inspect current authenticated actor",
          tags: ["Auth"],
          security: [{ BearerAuth: [] }],
          responses: { "200": { description: "Actor identity, role, and BYOK status" } },
        },
      },
      "/api/auth/providers": {
        get: {
          summary: "List enabled OAuth/login providers",
          tags: ["Auth"],
          responses: { "200": { description: "Provider flags" } },
        },
      },
      "/api/auth/logout": {
        post: {
          summary: "Revoke current Bearer JWT in Postgres",
          tags: ["Auth"],
          security: [{ BearerAuth: [] }],
          responses: { "200": { description: "Token revoked" } },
        },
      },
      "/api/demo/quota": {
        get: {
          summary: "Get IP demo quota and global daily pool status",
          tags: ["Demo"],
          responses: { "200": { description: "Current demo quota counts and pool spend" } },
        },
      },
      "/api/keys": {
        put: {
          summary: "Encrypt & store OpenRouter BYOK key (AES-256-GCM)",
          tags: ["BYOK Vault"],
          security: [{ BearerAuth: [] }],
          responses: {
            "200": { description: "Key encrypted and saved" },
            "403": { description: "Blocked for role=demo" },
          },
        },
        delete: {
          summary: "Delete stored BYOK key",
          tags: ["BYOK Vault"],
          security: [{ BearerAuth: [] }],
          responses: { "200": { description: "Key removed" } },
        },
      },
      "/api/spend": {
        get: {
          summary: "Get monthly FinOps spend, cap, and recent requests",
          tags: ["FinOps"],
          security: [{ BearerAuth: [] }],
          responses: { "200": { description: "Monthly spend summary" } },
        },
      },
      "/v1/chat/completions": {
        post: {
          summary: "OpenAI-compatible OpenRouter proxy with outbound secret redaction",
          tags: ["Gateway"],
          security: [{ BearerAuth: [] }],
          responses: {
            "200": { description: "Completion response (with X-Orp-Redactions header)" },
            "402": { description: "Missing BYOK key or monthly cap reached" },
            "429": { description: "Demo IP/Device quota exceeded" },
          },
        },
      },
      "/api/jobs": {
        get: {
          summary: "List tenant Cloud Runner jobs",
          tags: ["Cloud Runner"],
          security: [{ BearerAuth: [] }],
          responses: { "200": { description: "List of jobs" } },
        },
        post: {
          summary: "Queue a new Cloud Runner job",
          tags: ["Cloud Runner"],
          security: [{ BearerAuth: [] }],
          responses: {
            "201": { description: "Job queued" },
            "403": { description: "Blocked for role=demo" },
          },
        },
      },
      "/api/jobs/{id}/approve": {
        post: {
          summary: "Approve a job awaiting review",
          tags: ["Cloud Runner"],
          security: [{ BearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Job approved" } },
        },
      },
      "/api/jobs/{id}/stream": {
        get: {
          summary: "Stream live SSE job status updates",
          tags: ["Cloud Runner"],
          security: [{ BearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "text/event-stream" } },
        },
      },
      "/mcp": {
        post: {
          summary: "Remote Streamable MCP JSON-RPC 2.0 endpoint (get_spend, queue_cloud_job, get_job_status, approve_job)",
          tags: ["MCP"],
          security: [{ BearerAuth: [] }],
          responses: {
            "200": { description: "JSON-RPC 2.0 MCP response" },
            "401": { description: "Authentication required" },
          },
        },
      },
    },
  };
}

export function renderApiLandingHtml(opts: { dbOk: boolean; consoleUrl: string }): string {
  const safeConsoleUrl = escapeHtml(opts.consoleUrl);
  const statusLabel = opts.dbOk ? "Operational · Neon Postgres Connected" : "Degraded · DB Unreachable";
  const dotColor = opts.dbOk ? "#10b981" : "#f59e0b";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CVSTHRA Cloud API · Control Plane</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: radial-gradient(ellipse at top, rgba(16,185,129,0.12), transparent 55%), #09090b;
      color: #f4f4f5;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      width: 100%;
      max-width: 720px;
      background: rgba(24, 24, 27, 0.72);
      border: 1px solid #27272a;
      border-radius: 16px;
      padding: 28px;
      box-shadow: 0 24px 60px -20px rgba(0,0,0,0.7);
    }
    .top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 600; font-size: 16px; }
    .pill {
      display: inline-flex; align-items: center; gap: 6px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px; padding: 4px 10px; border-radius: 999px;
      border: 1px solid rgba(16,185,129,0.3); background: rgba(16,185,129,0.1); color: #6ee7b7;
    }
    .dot { width: 7px; height: 7px; border-radius: 999px; background: ${dotColor}; }
    h1 { margin: 20px 0 8px; font-size: 24px; letter-spacing: -0.02em; }
    p { margin: 0; font-size: 14px; line-height: 1.6; color: #a1a1aa; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 20px; }
    a.btn {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 9px 14px; border-radius: 8px; font-size: 12px; font-weight: 500;
      text-decoration: none; transition: 150ms ease;
    }
    a.primary { background: #059669; color: #fff; }
    a.primary:hover { background: #10b981; }
    a.secondary { background: #18181b; color: #e4e4e7; border: 1px solid #27272a; }
    a.secondary:hover { border-color: #3f3f46; }
    .routes {
      margin-top: 22px; border: 1px solid #27272a; border-radius: 12px;
      background: #09090b; overflow: hidden;
    }
    .route {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 10px 14px; border-bottom: 1px solid #18181b;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
    }
    .route:last-child { border-bottom: none; }
    .method { color: #34d399; font-weight: 600; min-width: 48px; display: inline-block; }
    .desc { color: #71717a; font-family: ui-sans-serif, sans-serif; font-size: 12px; }
  </style>
</head>
<body>
  <main class="card">
    <div class="top">
      <div class="brand">
        <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#18181b"/>
          <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7.25" stroke="#27272a" stroke-width="1.5"/>
          <path d="M7 10.5H13.5L17.5 16L13.5 21.5H7" stroke="#e4e4e7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M17.5 16H25" stroke="#10b981" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="24" cy="16" r="2.5" fill="#10b981"/>
        </svg>
        CVSTHRA Cloud API <span style="color:#71717a;font-weight:400;font-size:12px;">v${APP_VERSION}</span>
      </div>
      <span class="pill"><span class="dot"></span>${escapeHtml(statusLabel)}</span>
    </div>

    <h1>Multi-Tenant BYOK &amp; Cloud Runner Control Plane</h1>
    <p>This host serves the CVSTHRA Cloud HTTP API, AES-256-GCM key vault, and SSE sandbox endpoints. Use the interactive reference below or open the Web Console.</p>

    <div class="actions">
      <a class="btn primary" href="/docs">Open API Docs (Scalar)</a>
      <a class="btn secondary" href="/openapi.json">OpenAPI 3.1 JSON</a>
      <a class="btn secondary" href="${safeConsoleUrl}" target="_blank" rel="noreferrer">Open Web Console</a>
    </div>

    <div class="routes">
      <div class="route"><span><span class="method">GET</span>/health</span><span class="desc">Service &amp; Postgres status</span></div>
      <div class="route"><span><span class="method">POST</span>/api/auth/demo-login</span><span class="desc">View-only demo JWT (1/1 IP+Device)</span></div>
      <div class="route"><span><span class="method">POST</span>/v1/chat/completions</span><span class="desc">OpenAI-compatible OpenRouter proxy</span></div>
      <div class="route"><span><span class="method">GET</span>/api/jobs</span><span class="desc">Tenant Cloud Runner queue &amp; SSE</span></div>
      <div class="route"><span><span class="method">POST</span>/mcp</span><span class="desc">Remote MCP JSON-RPC 2.0 server</span></div>
    </div>
  </main>
</body>
</html>`;
}

export function renderScalarDocsHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CVSTHRA Cloud API Reference</title>
</head>
<body>
  <script id="api-reference" data-url="/openapi.json" data-theme="kepler"></script>
  <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
</body>
</html>`;
}

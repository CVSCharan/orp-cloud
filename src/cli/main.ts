#!/usr/bin/env bun
import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolveCloudConfigDir, resolveCompatEnv } from "../brandCompat.js";
import { join } from "node:path";
import { APP_VERSION } from "../version";

export interface CliCredentials {
  apiUrl: string;
  token: string;
}

function renderCliAuthSuccessHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ORP Cloud CLI — Signed In</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
      padding: 24px; background: #09090b; color: #f4f4f5;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background-image:
        radial-gradient(600px circle at 50% 25%, rgba(16, 185, 129, 0.14), transparent 70%),
        linear-gradient(to right, rgba(255,255,255,0.025) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(255,255,255,0.025) 1px, transparent 1px);
      background-size: auto, 32px 32px, 32px 32px;
    }
    .card {
      width: 100%; max-width: 460px; padding: 32px; border-radius: 20px;
      background: linear-gradient(180deg, rgba(24,24,27,0.92), rgba(9,9,11,0.96));
      border: 1px solid rgba(63,63,70,0.6);
      box-shadow: 0 24px 64px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.06);
      text-align: center;
    }
    .brand { display: inline-flex; align-items: center; gap: 10px; margin-bottom: 20px; color: #e4e4e7; font-size: 13px; font-weight: 600; letter-spacing: -0.01em; }
    .ring {
      width: 56px; height: 56px; margin: 0 auto 18px; border-radius: 999px;
      display: flex; align-items: center; justify-content: center;
      background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.35);
      box-shadow: 0 0 28px rgba(16,185,129,0.22);
    }
    .pill {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
      background: rgba(16,185,129,0.14); border: 1px solid rgba(16,185,129,0.28);
      color: #34d399; font-size: 11px; font-weight: 600; letter-spacing: 0.03em; text-transform: uppercase;
      margin-bottom: 12px;
    }
    h1 { margin: 0 0 8px; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
    p { margin: 0 0 20px; color: #a1a1aa; font-size: 13px; line-height: 1.55; }
    .term {
      text-align: left; padding: 12px 14px; border-radius: 12px; margin-bottom: 20px;
      background: #09090b; border: 1px solid #27272a;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 1.65; color: #d4d4d8;
    }
    .prompt { color: #10b981; user-select: none; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; width: 100%;
      padding: 10px 16px; border-radius: 10px; font-size: 13px; font-weight: 600;
      background: #10b981; color: #052e16; text-decoration: none; border: none; cursor: pointer;
    }
    .btn:hover { background: #34d399; }
    .foot { margin-top: 14px; font-size: 11px; color: #71717a; }
  </style>
</head>
<body>
  <main class="card">
    <div class="brand">
      <svg width="24" height="24" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <rect x="1.5" y="1.5" width="33" height="33" rx="9" fill="#18181b" stroke="#27272a"/>
        <path d="M9.5 11.5h4.2l5 6.5-5 6.5H9.5" stroke="#a1a1aa" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M18.7 18h7.8" stroke="#10b981" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="9.5" cy="11.5" r="2.1" fill="#a1a1aa"/>
        <circle cx="9.5" cy="24.5" r="2.1" fill="#a1a1aa"/>
        <circle cx="26.5" cy="18" r="2.7" fill="#10b981"/>
      </svg>
      <span>Open Router Platform</span>
    </div>
    <div class="ring">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12"/>
      </svg>
    </div>
    <div class="pill">CLI Authenticated</div>
    <h1>You're signed in</h1>
    <p>Your session token is saved locally with <code>0600</code> file permissions. You can return to your terminal now.</p>
    <div class="term">
      <div><span class="prompt">$ </span>orp-cloud whoami</div>
      <div><span class="prompt">$ </span>orp-cloud spend</div>
    </div>
    <button class="btn" type="button" onclick="window.close()">Close This Tab</button>
    <div class="foot">If the tab does not close automatically, you may close it safely.</div>
  </main>
  <script>window.history.replaceState(null,'','/callback');</script>
</body>
</html>`;
}

export function getConfigDir(env: Record<string, string | undefined> = process.env): string {
  return resolveCloudConfigDir(env, homedir());
}

export function getCredentialsPath(env: Record<string, string | undefined> = process.env): string {
  return join(getConfigDir(env), "auth.json");
}

export function saveCredentials(
  creds: CliCredentials,
  env: Record<string, string | undefined> = process.env,
): string {
  const dir = getConfigDir(env);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const filePath = getCredentialsPath(env);
  writeFileSync(filePath, JSON.stringify(creds, null, 2), { encoding: "utf8", mode: 0o600 });
  try {
    chmodSync(filePath, 0o600);
  } catch {
    // ignore on platforms without POSIX chmod
  }
  return filePath;
}

export function loadCredentials(
  env: Record<string, string | undefined> = process.env,
): CliCredentials | null {
  const filePath = getCredentialsPath(env);
  if (!existsSync(filePath)) return null;
  try {
    const raw = JSON.parse(readFileSync(filePath, "utf8")) as Partial<CliCredentials>;
    if (!raw.apiUrl || !raw.token) return null;
    return { apiUrl: raw.apiUrl.replace(/\/+$/, ""), token: raw.token };
  } catch {
    return null;
  }
}

export function clearCredentials(env: Record<string, string | undefined> = process.env): boolean {
  const filePath = getCredentialsPath(env);
  if (!existsSync(filePath)) return false;
  rmSync(filePath, { force: true });
  return true;
}

export function normalizeGitHubRemoteUrl(remoteUrl: string): string {
  const trimmed = remoteUrl.trim().replace(/\.git$/, "");
  const sshMatch = /^git@github\.com:([^/]+\/[^/]+)$/.exec(trimmed);
  if (sshMatch) {
    return `https://github.com/${sshMatch[1]}`;
  }
  return trimmed;
}

const BOOLEAN_FLAGS = new Set(["debug", "verbose", "json", "watch", "no-browser", "help"]);

function parseFlags(args: string[]): { positionals: string[]; flags: Record<string, string | boolean> } {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (!BOOLEAN_FLAGS.has(key) && next !== undefined && !next.startsWith("--")) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}

function describeError(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as Error & { cause?: unknown }).cause;
    if (cause instanceof Error && cause.message) {
      return `${err.message} (${cause.message})`;
    }
    return err.message;
  }
  return String(err);
}

function redactToken(token: string): string {
  if (token.length <= 8) return "***";
  return `${token.slice(0, 4)}...${token.slice(-4)}`;
}

export const CLI_VERSION = APP_VERSION;

export async function runCli(
  argv: string[],
  deps: {
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
    stdout?: (msg: string) => void;
    detectGitOrigin?: () => string | null;
    openBrowser?: (url: string) => void;
  } = {},
): Promise<number> {
  const env = deps.env ?? process.env;
  const fetchFn = deps.fetchImpl ?? fetch;
  const out = deps.stdout ?? ((msg: string) => console.log(msg));
  const debugFlags = new Set<string>();
  const rawArgs: string[] = [];
  for (const arg of argv) {
    if (arg === "--debug" || arg === "--verbose" || arg === "-d") {
      debugFlags.add(arg);
    } else {
      rawArgs.push(arg);
    }
  }
  const debug =
    debugFlags.size > 0 || resolveCompatEnv(env, "CVSTHRA_CLOUD_DEBUG", "ORP_CLOUD_DEBUG") === "1";
  const dbg = (msg: string) => {
    if (debug) out(`[debug] ${msg}`);
  };
  const [cmd, sub, ...rest] = rawArgs;
  dbg(`command=${cmd ?? "(none)"} args=${JSON.stringify(rawArgs)} debug=${debug}`);

  if (cmd === "--version" || cmd === "-V" || cmd === "version") {
    out(`orp-cloud ${CLI_VERSION}`);
    return 0;
  }

  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    out(
      [
        `orp-cloud CLI v${CLI_VERSION} (use anywhere without cloning)`,
        "",
        "Commands:",
        "  login [--api-url <url>] [--token <jwt>] Browser OAuth or token login",
        "  logout                                  Remove saved credentials",
        "  whoami [--json]                         Show signed-in user & BYOK status",
        "  key set <sk-or-v1-...>                  Encrypt & store BYOK OpenRouter key",
        "  key delete                              Remove stored BYOK key",
        "  spend [--json]                          Show monthly BYOK spend vs cap",
        '  run "<prompt>" [--repo <url>] [--mode review|turbo] [--watch] [--json]',
        "  jobs [--json]                           List Cloud Runner jobs",
        "  approve <job-id> [--json]               Approve awaiting_review job",
        "  --version                               Print CLI version",
        "",
        "Global flags:",
        "  --debug, --verbose                      Print request/auth/config diagnostics (or ORP_CLOUD_DEBUG=1)",
      ].join("\n"),
    );
    return 0;
  }

  if (cmd === "login") {
    const { flags } = parseFlags([sub, ...rest].filter(Boolean));
    const apiUrl = String(
      flags["api-url"] ||
        resolveCompatEnv(env, "CVSTHRA_CLOUD_API_URL", "ORP_CLOUD_API_URL") ||
        "http://127.0.0.1:8080",
    ).replace(
      /\/+$/,
      "",
    );
    const token = typeof flags.token === "string" ? flags.token.trim() : "";
    if (token) {
      const path = saveCredentials({ apiUrl, token }, env);
      dbg(`saved credentials to ${path} for ${apiUrl} token=${redactToken(token)}`);
      out(`Saved credentials to ${path} (${apiUrl})`);
      return 0;
    }

    // Preflight: verify the server is reachable and GitHub OAuth is actually configured
    // before opening a browser tab that would otherwise show ERR_CONNECTION_REFUSED / 501.
    const providersUrl = `${apiUrl}/api/auth/providers`;
    dbg(`preflight GET ${providersUrl}`);
    let providersResp: Response | null = null;
    let providersError: string | null = null;
    try {
      providersResp = await fetchFn(providersUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(5_000),
      });
    } catch (err) {
      providersError = describeError(err);
    }
    if (!providersResp) {
      dbg(`preflight error: ${providersError}`);
      out(
        [
          `Cannot reach ORP Cloud at ${apiUrl}.`,
          `  ${providersError}`,
          "",
          "Start the API server first (local dev: from orp-cloud run `bun run dev:all`,",
          "or `bun run dev` for just :8080), or pass --api-url <url>.",
          "",
          "Skipping browser login to avoid a dead tab.",
        ].join("\n"),
      );
      return 1;
    }
    let providers: { github_enabled?: boolean; dev_login_enabled?: boolean } = {};
    try {
      providers = (await providersResp.json()) as typeof providers;
    } catch (err) {
      dbg(`preflight JSON parse error: ${describeError(err)}`);
    }
    dbg(
      `preflight status=${providersResp.status} github_enabled=${String(providers.github_enabled)} dev_login_enabled=${String(providers.dev_login_enabled)}`,
    );
    if (!providersResp.ok) {
      out(
        `Server at ${apiUrl} responded HTTP ${providersResp.status} to /api/auth/providers.\n` +
          "Check that --api-url points at an orp-cloud API server.",
      );
      return 1;
    }
    if (!providers.github_enabled) {
      const hint = providers.dev_login_enabled
        ? [
            "Dev login is enabled on this server. Get a token with:",
            `  ${apiUrl}/api/auth/demo-login`,
            "or set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in orp-cloud/.env and restart the server.",
          ]
        : [
            "Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in orp-cloud/.env and restart the server,",
            "or use token login: orp-cloud login --api-url <url> --token <YOUR_JWT>",
          ];
      out(
        [
          `GitHub OAuth is not configured on ${apiUrl} (HTTP 501 if opened).`,
          ...hint.map((line) => `  ${line}`),
          "",
          "Skipping browser login to avoid a dead tab.",
        ].join("\n"),
      );
      return 1;
    }

    if (flags["no-browser"]) {
      out(
        `Open ${apiUrl}/api/auth/github in your browser, then run:\n  orp-cloud login --api-url ${apiUrl} --token <YOUR_JWT>`,
      );
      return 1;
    }

    let resolveToken!: (tok: string | null) => void;
    const tokenPromise = new Promise<string | null>((resolve) => {
      resolveToken = resolve;
    });
    const cliNonce = randomUUID();
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch(req) {
        const u = new URL(req.url);
        if (u.pathname === "/callback") {
          const cbNonce = u.searchParams.get("nonce")?.trim() || "";
          if (cbNonce !== cliNonce) {
            return new Response("Invalid OAuth callback nonce.", { status: 403 });
          }
          const cbToken = u.searchParams.get("token")?.trim() || null;
          resolveToken(cbToken);
          return new Response(renderCliAuthSuccessHtml(), {
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
              "Referrer-Policy": "no-referrer",
              "X-Content-Type-Options": "nosniff",
            },
          });
        }
        return new Response("Not found", { status: 404 });
      },
    });
    const authUrl = `${apiUrl}/api/auth/github?cli_port=${server.port}&cli_nonce=${encodeURIComponent(cliNonce)}`;
    dbg(`authUrl=${authUrl}`);
    out(`Opening browser for GitHub login: ${authUrl}`);
    if (deps.openBrowser) {
      deps.openBrowser(authUrl);
    } else {
      const opener =
        process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
      const openArgs = process.platform === "win32" ? ["/c", "start", "", authUrl] : [authUrl];
      try {
        Bun.spawn([opener, ...openArgs], { stdout: "ignore", stderr: "ignore" });
      } catch (err) {
        dbg(`browser open failed: ${describeError(err)}`);
        // user can open printed URL manually
      }
    }
    dbg("waiting for callback on loopback...");
    const timer = setTimeout(() => resolveToken(null), 120_000);
    const received = await tokenPromise;
    clearTimeout(timer);
    await Bun.sleep(150);
    server.stop(false);
    if (!received) {
      dbg("login timed out or failed");
      out("Login timed out or failed. You can also run: orp-cloud login --token <YOUR_JWT>");
      return 1;
    }
    dbg(`login succeeded, token=${redactToken(received)}`);
    const path = saveCredentials({ apiUrl, token: received }, env);
    out(`Saved credentials to ${path} (${apiUrl})`);
    return 0;
  }

  if (cmd === "logout") {
    const existing = loadCredentials(env);
    if (existing) {
      dbg(`logging out from ${existing.apiUrl} token=${redactToken(existing.token)}`);
      try {
        await fetchFn(`${existing.apiUrl}/api/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${existing.token}` },
        });
      } catch (err) {
        dbg(`logout server call failed: ${describeError(err)} (local credentials cleared anyway)`);
        // best-effort server revocation; always clear local credentials
      }
    }
    const removed = clearCredentials(env);
    out(removed ? "Signed out." : "No saved credentials found.");
    return 0;
  }

  const creds = loadCredentials(env);
  if (!creds) {
    out("Not logged in. Run: orp-cloud login --api-url <url> --token <jwt>");
    return 1;
  }

  const authHeaders = {
    Authorization: `Bearer ${creds.token}`,
    "Content-Type": "application/json",
  };
  dbg(`using credentials from ${getCredentialsPath(env)} apiUrl=${creds.apiUrl}`);

  if (cmd === "whoami") {
    const { flags } = parseFlags([sub, ...rest].filter(Boolean));
    dbg(`GET ${creds.apiUrl}/api/auth/me`);
    const res = await fetchFn(`${creds.apiUrl}/api/auth/me`, { headers: authHeaders });
    const data = (await res.json()) as Record<string, unknown>;
    dbg(`response status=${res.status}`);
    if (!res.ok) {
      out(`Error (${res.status}): ${JSON.stringify(data)}`);
      return 1;
    }
    if (flags.json) {
      out(JSON.stringify(data));
      return 0;
    }
    out(
      `User: ${data.email ?? "unknown"} | Role: ${data.role} | BYOK: ${data.has_byok_key ? data.key_prefix : "none"}`,
    );
    return 0;
  }

  if (cmd === "key") {
    if (sub === "set") {
      const apiKey = rest[0]?.trim();
      if (!apiKey) {
        out("Usage: orp-cloud key set <sk-or-v1-...>");
        return 1;
      }
      const res = await fetchFn(`${creds.apiUrl}/api/keys`, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({ api_key: apiKey }),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        out(`Error (${res.status}): ${JSON.stringify(data)}`);
        return 1;
      }
      out(`Encrypted & saved BYOK key (${data.key_prefix})`);
      return 0;
    }
    if (sub === "delete") {
      const res = await fetchFn(`${creds.apiUrl}/api/keys`, {
        method: "DELETE",
        headers: authHeaders,
      });
      out(res.ok ? "BYOK key deleted." : `Error (${res.status})`);
      return res.ok ? 0 : 1;
    }
    out("Usage: orp-cloud key <set|delete>");
    return 1;
  }

  if (cmd === "spend") {
    const { flags } = parseFlags([sub, ...rest].filter(Boolean));
    const res = await fetchFn(`${creds.apiUrl}/api/spend`, { headers: authHeaders });
    const data = (await res.json()) as { monthly_spend_usd?: number; monthly_cap_usd?: number };
    if (!res.ok) {
      out(`Error (${res.status}): ${JSON.stringify(data)}`);
      return 1;
    }
    if (flags.json) {
      out(JSON.stringify(data));
      return 0;
    }
    out(
      `Monthly Spend: $${Number(data.monthly_spend_usd ?? 0).toFixed(4)} / $${Number(data.monthly_cap_usd ?? 15).toFixed(2)}`,
    );
    return 0;
  }

  if (cmd === "run") {
    const { positionals, flags } = parseFlags([sub, ...rest].filter(Boolean));
    const prompt = positionals.join(" ").trim();
    if (!prompt) {
      out('Usage: orp-cloud run "<prompt>" [--repo <url>] [--branch main] [--mode review|turbo] [--watch]');
      return 1;
    }
    const detectedOrigin =
      deps.detectGitOrigin?.() ??
      (() => {
        try {
          const proc = Bun.spawnSync(["git", "remote", "get-url", "origin"], {
            stdout: "pipe",
            stderr: "ignore",
          });
          return proc.exitCode === 0 ? new TextDecoder().decode(proc.stdout).trim() : null;
        } catch {
          return null;
        }
      })();
    const rawRepo = typeof flags.repo === "string" ? flags.repo : detectedOrigin || "";
    if (!rawRepo) {
      out("Could not detect git origin. Pass --repo https://github.com/<owner>/<repo>");
      return 1;
    }
    const repoUrl = normalizeGitHubRemoteUrl(rawRepo);
    const branch = typeof flags.branch === "string" ? flags.branch : "main";
    const mode = flags.mode === "turbo" ? "turbo" : "review";

    const res = await fetchFn(`${creds.apiUrl}/api/jobs`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ repo_url: repoUrl, branch, mode, prompt }),
    });
    const job = (await res.json()) as { id?: string; status?: string; detail?: string };
    if (!res.ok) {
      out(`Error (${res.status}): ${job.detail ?? JSON.stringify(job)}`);
      return 1;
    }
    if (flags.json) {
      out(JSON.stringify(job));
    } else {
      out(`Queued job ${job.id} (${mode}) on ${repoUrl}@${branch} [status=${job.status}]`);
    }

    if (flags.watch && job.id) {
      const streamRes = await fetchFn(`${creds.apiUrl}/api/jobs/${job.id}/stream`, {
        headers: authHeaders,
      });
      if (streamRes.ok && streamRes.body) {
        const reader = streamRes.body.getReader();
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const text = decoder.decode(value, { stream: true });
          for (const line of text.split("\n")) {
            if (line.startsWith("data: ")) {
              out(line.slice(6));
            }
          }
        }
      }
    }
    return 0;
  }

  if (cmd === "jobs") {
    const { flags } = parseFlags([sub, ...rest].filter(Boolean));
    const res = await fetchFn(`${creds.apiUrl}/api/jobs`, { headers: authHeaders });
    const data = (await res.json()) as {
      jobs?: Array<{ id: string; mode: string; status: string; prompt: string }>;
    };
    if (!res.ok) {
      out(`Error (${res.status})`);
      return 1;
    }
    if (flags.json) {
      out(JSON.stringify(data));
      return 0;
    }
    for (const j of data.jobs ?? []) {
      out(`${j.id.slice(0, 8)}  ${j.mode.padEnd(6)}  ${j.status.padEnd(15)}  ${j.prompt.slice(0, 60)}`);
    }
    return 0;
  }

  if (cmd === "approve") {
    const { positionals, flags } = parseFlags([sub, ...rest].filter(Boolean));
    const jobId = positionals[0]?.trim();
    if (!jobId) {
      out("Usage: orp-cloud approve <job-id> [--json]");
      return 1;
    }
    const res = await fetchFn(`${creds.apiUrl}/api/jobs/${jobId}/approve`, {
      method: "POST",
      headers: authHeaders,
    });
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      out(`Error (${res.status}): ${JSON.stringify(data)}`);
      return 1;
    }
    out(flags.json ? JSON.stringify(data) : `Approved job ${data.id} -> status=${data.status}`);
    return 0;
  }

  out(`Unknown command: ${cmd}. Run 'orp-cloud --help'.`);
  return 1;
}

if (import.meta.main) {
  const code = await runCli(process.argv.slice(2));
  process.exit(code);
}

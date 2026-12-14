import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { APP_VERSION } from "../version";

export interface CliCredentials {
  apiUrl: string;
  token: string;
}

export function getConfigDir(env: Record<string, string | undefined> = process.env): string {
  return env.ORP_CLOUD_CONFIG_DIR || join(homedir(), ".config", "orp-cloud");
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

function parseFlags(args: string[]): { positionals: string[]; flags: Record<string, string | boolean> } {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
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
  const [cmd, sub, ...rest] = argv;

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
      ].join("\n"),
    );
    return 0;
  }

  if (cmd === "login") {
    const { flags } = parseFlags([sub, ...rest].filter(Boolean));
    const apiUrl = String(flags["api-url"] || env.ORP_CLOUD_API_URL || "http://127.0.0.1:8080").replace(
      /\/+$/,
      "",
    );
    const token = typeof flags.token === "string" ? flags.token.trim() : "";
    if (token) {
      const path = saveCredentials({ apiUrl, token }, env);
      out(`Saved credentials to ${path} (${apiUrl})`);
      return 0;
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
          return new Response(
            "<!doctype html><html><body style='margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:Inter,system-ui,sans-serif;background:#09090b;color:#f4f4f5'><div style='max-width:420px;padding:28px;border:1px solid #27272a;border-radius:14px;background:#18181b;text-align:center'><div style='display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(16,185,129,.15);color:#34d399;font-size:12px;font-weight:600;margin-bottom:12px'>Authenticated</div><h2 style='margin:0 0 8px;font-size:18px'>ORP Cloud CLI Signed In</h2><p style='margin:0;color:#a1a1aa;font-size:13px;line-height:1.5'>You can close this browser tab and return to your terminal.</p></div><script>window.history.replaceState(null,'','/callback');</script></body></html>",
            { headers: { "Content-Type": "text/html; charset=utf-8" } },
          );
        }
        return new Response("Not found", { status: 404 });
      },
    });
    const authUrl = `${apiUrl}/api/auth/github?cli_port=${server.port}&cli_nonce=${encodeURIComponent(cliNonce)}`;
    out(`Opening browser for GitHub login: ${authUrl}`);
    if (deps.openBrowser) {
      deps.openBrowser(authUrl);
    } else {
      const opener =
        process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
      const openArgs = process.platform === "win32" ? ["/c", "start", "", authUrl] : [authUrl];
      try {
        Bun.spawn([opener, ...openArgs], { stdout: "ignore", stderr: "ignore" });
      } catch {
        // user can open printed URL manually
      }
    }
    const timer = setTimeout(() => resolveToken(null), 120_000);
    const received = await tokenPromise;
    clearTimeout(timer);
    await Bun.sleep(150);
    server.stop(false);
    if (!received) {
      out("Login timed out or failed. You can also run: orp-cloud login --token <YOUR_JWT>");
      return 1;
    }
    const path = saveCredentials({ apiUrl, token: received }, env);
    out(`Saved credentials to ${path} (${apiUrl})`);
    return 0;
  }

  if (cmd === "logout") {
    const existing = loadCredentials(env);
    if (existing) {
      try {
        await fetchFn(`${existing.apiUrl}/api/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${existing.token}` },
        });
      } catch {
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

  if (cmd === "whoami") {
    const { flags } = parseFlags([sub, ...rest].filter(Boolean));
    const res = await fetchFn(`${creds.apiUrl}/api/auth/me`, { headers: authHeaders });
    const data = (await res.json()) as Record<string, unknown>;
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

import { loadConfig } from "../config";
import { PostgresRepository } from "../db/repository";
import { GitSandboxExecutor } from "./gitSandbox";
import { DryRunSandboxExecutor, runWorkerLoop } from "./runner";

const config = loadConfig();
const repo = new PostgresRepository(config.databaseUrl);
const executor =
  process.env.ORP_SANDBOX_MODE === "git"
    ? new GitSandboxExecutor()
    : new DryRunSandboxExecutor();

console.log(
  `[orp-cloud] Starting Cloud Runner worker (mode=${process.env.ORP_SANDBOX_MODE === "git" ? "git" : "dry-run"})...`,
);
await runWorkerLoop(repo, { executor, webhookUrl: config.alertWebhookUrl || undefined });

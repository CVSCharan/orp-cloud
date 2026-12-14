import { loadConfig } from "../config";
import { PostgresRepository } from "../db/repository";
import { DockerSandboxExecutor } from "./dockerSandbox";
import { GitSandboxExecutor } from "./gitSandbox";
import { DryRunSandboxExecutor, runWorkerLoop } from "./runner";

const config = loadConfig();
const repo = new PostgresRepository(config.databaseUrl);
const mode = process.env.ORP_SANDBOX_MODE ?? "dry-run";
const executor =
  mode === "docker"
    ? new DockerSandboxExecutor({ image: process.env.ORP_DOCKER_IMAGE || undefined })
    : mode === "git"
      ? new GitSandboxExecutor()
      : new DryRunSandboxExecutor();

console.log(`[orp-cloud] Starting Cloud Runner worker (mode=${mode})...`);
await runWorkerLoop(repo, { executor, webhookUrl: config.alertWebhookUrl || undefined });

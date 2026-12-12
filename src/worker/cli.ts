import { loadConfig } from "../config";
import { PostgresRepository } from "../db/repository";
import { runWorkerLoop } from "./runner";

const config = loadConfig();
const repo = new PostgresRepository(config.databaseUrl);

console.log("[orp-cloud] Starting background Cloud Runner worker...");
await runWorkerLoop(repo);

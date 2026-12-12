import { createApp } from "./api/app";
import { loadConfig } from "./config";
import { PostgresRepository } from "./db/repository";

const config = loadConfig();
const repo = new PostgresRepository(config.databaseUrl);
const app = createApp({ repo, config });

export default {
  port: config.port,
  fetch: app.fetch,
};

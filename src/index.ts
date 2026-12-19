import { createApp } from "./api/app";
import { loadConfig } from "./config";
import { PostgresRepository } from "./db/repository";

const config = loadConfig();
const repo = new PostgresRepository(config.databaseUrl);
const peerIpByRequest = new WeakMap<Request, string>();
const app = createApp({
  repo,
  config,
  getPeerIp: (req) => peerIpByRequest.get(req) ?? null,
});

export default {
  port: config.port,
  fetch(req: Request, server?: { requestIP?(req: Request): { address: string } | null }) {
    const addr = server?.requestIP?.(req)?.address;
    if (addr) {
      peerIpByRequest.set(req, addr);
    }
    return app.fetch(req);
  },
};

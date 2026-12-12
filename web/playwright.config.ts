import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: 1,
  timeout: 30_000,
  use: {
    baseURL: "http://127.0.0.1:5175",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "PORT=18085 /Users/cvs/.bun/bin/bun ../src/e2eServer.ts",
      url: "http://127.0.0.1:18085/health",
      reuseExistingServer: false,
    },
    {
      command:
        "VITE_API_PROXY_TARGET=http://127.0.0.1:18085 /Users/cvs/.bun/bin/bun run dev -- --host 127.0.0.1 --port 5175",
      url: "http://127.0.0.1:5175",
      reuseExistingServer: false,
    },
  ],
});

/**
 * Cross-platform dev runner: starts the API server (:8080) and the Vite web UI (:5173)
 * together with one command (`bun run dev:all`). Works on macOS, Linux, and Windows.
 */
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

interface Child {
  name: string;
  proc: ReturnType<typeof spawn>;
}

const isWin = process.platform === "win32";
const bunCmd = isWin ? "bun.exe" : "bun";

const children: Child[] = [];

function start(name: string, args: string[], cwd: string, color: string): void {
  const proc = spawn(bunCmd, args, {
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, FORCE_COLOR: "1" },
  });
  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  const pipe = (stream: NodeJS.ReadableStream, target: NodeJS.WriteStream) => {
    stream.on("data", (chunk: Buffer) => {
      for (const line of chunk.toString().split("\n")) {
        if (line.length > 0) target.write(`${prefix}${line}\n`);
      }
    });
  };
  pipe(proc.stdout, process.stdout);
  pipe(proc.stderr, process.stderr);
  proc.on("exit", (code, signal) => {
    console.log(`${prefix}exited (code=${code ?? "null"}, signal=${signal ?? "none"})`);
    shutdown(code ?? 1);
  });
  children.push({ name, proc });
}

let shuttingDown = false;
function shutdown(code: number): void {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const { proc } of children) {
    if (!proc.killed) {
      proc.kill(isWin ? undefined : "SIGTERM");
    }
  }
  setTimeout(() => process.exit(code), 150);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const webDir = resolve(root, "web");

start("api", ["--watch", "src/index.ts"], root, "36");
start("web", ["run", "dev"], webDir, "35");

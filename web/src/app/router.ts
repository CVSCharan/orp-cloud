import type { ConsoleRoute, RoleView } from "../types";

export type AppSurface = "marketing" | "login" | "console";

export interface RouteMeta {
  id: ConsoleRoute;
  label: string;
  description: string;
  group: "WORKSPACE" | "ADMINISTRATION";
  adminOnly?: boolean;
}

export const CONSOLE_ROUTES: RouteMeta[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    description: "Workspace overview, budget status, and quick actions.",
    group: "WORKSPACE",
  },
  {
    id: "playground",
    label: "AI Playground",
    description: "Test prompts, inspect routing, and review token & cost telemetry.",
    group: "WORKSPACE",
  },
  {
    id: "usage",
    label: "Usage & Ledger",
    description: "Monthly spend meter and metadata-only request history.",
    group: "WORKSPACE",
  },
  {
    id: "byok",
    label: "BYOK & Routing",
    description: "AES-256-GCM OpenRouter vault and browser-local model route order.",
    group: "WORKSPACE",
  },
  {
    id: "connections",
    label: "Connections",
    description: "ORP CLI setup and Remote MCP JSON-RPC configuration.",
    group: "WORKSPACE",
  },
  {
    id: "runner",
    label: "Cloud Runner",
    description: "Experimental sandbox job queue and inspection review.",
    group: "WORKSPACE",
  },
  {
    id: "admin",
    label: "Admin",
    description: "User roles, monthly caps, demo quotas, and system-wide telemetry.",
    group: "ADMINISTRATION",
    adminOnly: true,
  },
];

const VALID_ROUTES = new Set<ConsoleRoute>(CONSOLE_ROUTES.map((r) => r.id));

export function parseSurface(hash: string): AppSurface {
  const cleaned = hash.replace(/^#\/?/, "").split("?")[0].trim();
  if (cleaned === "login") return "login";
  if (VALID_ROUTES.has(cleaned as ConsoleRoute)) return "console";
  return "marketing";
}

export function parseConsoleHash(hash: string, role?: RoleView): ConsoleRoute {
  const cleaned = hash.replace(/^#\/?/, "").split("?")[0].trim() as ConsoleRoute;
  if (!VALID_ROUTES.has(cleaned)) {
    return "dashboard";
  }
  if (cleaned === "admin" && role !== "admin") {
    return "dashboard";
  }
  return cleaned;
}

export function getRouteMeta(route: ConsoleRoute): RouteMeta {
  return CONSOLE_ROUTES.find((r) => r.id === route) ?? CONSOLE_ROUTES[0];
}

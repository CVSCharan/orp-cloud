export interface ProductShowcaseItem {
  id: string;
  name: string;
  eyebrow: string;
  tagline: string;
  description: string;
  bullets: string[];
  ctaLabel: string;
  ctaHref: string;
  status: "live" | "planned";
}

/**
 * Data-driven product catalog for the marketing surface.
 * Adding a new product (e.g. an algo trading desk) only requires appending an entry here.
 */
export const PRODUCT_SHOWCASE: ProductShowcaseItem[] = [
  {
    id: "orp-cloud",
    name: "ORP Cloud",
    eyebrow: "CONTROL PLANE · v0.2.2",
    tagline: "Multi-tenant AI control plane for teams and self-hosters.",
    description:
      "Centralize OpenRouter BYOK keys with AES-256-GCM, enforce atomic Postgres budget reservations, and run persistent workspaces across web, CLI, and Remote MCP.",
    bullets: [
      "AES-256-GCM BYOK vault with per-tenant AAD",
      "Atomic pre-request budget reservation & usage.cost reconciliation",
      "Persistent projects, threads, and Remote MCP (POST /mcp)",
    ],
    ctaLabel: "Explore Console",
    ctaHref: "#/login",
    status: "live",
  },
  {
    id: "orp-gateway",
    name: "ORP Gateway",
    eyebrow: "LOCAL EDITION · v0.7.1",
    tagline: "Zero-config local proxy for Claude Code, Cursor, and Codex.",
    description:
      "Run a single lightweight daemon on your laptop for local SQLite spend caps, outbound secret redaction, automatic model routing, and OpenTelemetry spans.",
    bullets: [
      "Anthropic /v1/messages & OpenAI /v1/responses adapters",
      "Outbound secret-redaction firewall before upstream calls",
      "Local SQLite spend guard + GenAI OpenTelemetry spans",
    ],
    ctaLabel: "View on GitHub",
    ctaHref: "https://github.com/CVSCharan/orp-gateway",
    status: "live",
  },
];

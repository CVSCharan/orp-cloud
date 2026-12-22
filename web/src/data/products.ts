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
    eyebrow: "CONTROL PLANE · v0.2.3",
    tagline: "Multi-tenant AI control plane for teams and self-hosters.",
    description:
      "Store OpenRouter keys in an encrypted vault, enforce monthly spend caps before calls leave your server, and work across the web workspace, CLI, and Remote MCP.",
    bullets: [
      "Encrypted BYOK vault with per-user tenant isolation",
      "Pre-request budget checks reconciled against actual provider cost",
      "Persistent projects, team roles, and Remote MCP (POST /mcp)",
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

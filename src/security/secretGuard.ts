const SECRET_PATTERNS: ReadonlyArray<[string, RegExp]> = [
  ["OPENROUTER_KEY", /sk-or-v1-[A-Za-z0-9]{16,}/g],
  ["ANTHROPIC_KEY", /sk-ant-[A-Za-z0-9_-]{16,}/g],
  ["OPENAI_KEY", /sk-(?:proj-)?[A-Za-z0-9_-]{20,}/g],
  ["GITHUB_TOKEN", /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9._-]{20,}/g],
  ["AWS_ACCESS_KEY", /AKIA[0-9A-Z]{16}/g],
  [
    "PRIVATE_KEY_PEM",
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  ],
];

export function redactText(text: string): { text: string; count: number } {
  let clean = text;
  let total = 0;
  for (const [label, pattern] of SECRET_PATTERNS) {
    clean = clean.replace(pattern, () => {
      total += 1;
      return `[REDACTED:${label}]`;
    });
  }
  return { text: clean, count: total };
}

export function redactMessages(messages: Array<Record<string, unknown>>): {
  messages: Array<Record<string, unknown>>;
  redactions: number;
} {
  let totalRedactions = 0;
  const cleaned = messages.map((msg) => {
    const copy = { ...msg };
    if (typeof copy.content === "string") {
      const res = redactText(copy.content);
      copy.content = res.text;
      totalRedactions += res.count;
    } else if (Array.isArray(copy.content)) {
      copy.content = copy.content.map((part) => {
        if (part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string") {
          const res = redactText((part as { text: string }).text);
          totalRedactions += res.count;
          return { ...part, text: res.text };
        }
        return part;
      });
    }
    return copy;
  });
  return { messages: cleaned, redactions: totalRedactions };
}

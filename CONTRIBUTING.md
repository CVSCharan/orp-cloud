# Contributing to ORP Cloud

**ORP Cloud** is the self-hostable multi-tenant edition of **Open Router Platform** (alongside the local-first [`orp-gateway`](https://github.com/CVSCharan/orp-gateway)).

## Local Development

```bash
bun install
cp .env.example .env
bun run typecheck
bun run test
```

For the web console (`web/`):
```bash
cd web
bun install
bun run lint
bun run test
bun run build
bun run test:e2e
```

## Pull Request Checklist
- Keep `tsc --noEmit`, `bun test ./tests`, `oxlint`, `vitest run`, `vite build`, and `playwright test` green.
- Never commit `.env`, API keys, or real database URLs.
- Update `docs/architecture.md` or `web/README.md` when adding endpoints or UI views.

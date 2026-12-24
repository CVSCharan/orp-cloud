# CVSTHRA Rebranding Verification Checklist (Gate 0.1E–0.1G)

## Brand & Design (`0.1E` / `0.1G`)
- [ ] Logo Concept 2 (Split-Gate `C`) visually approved in `brand-concepts/comparison-board.html`
- [ ] Symbol recognizable at `16×16` and in monochrome (no Indigo)
- [ ] `brand/` masters + favicons (`16/24/32/48/180/192/512`) + `tokens/design-tokens.css` generated
- [ ] Cloud & Gateway share `@cvsthra` tokens, `Geist` / `Geist Mono`, and pass WCAG 2.2 AA contrast
- [ ] Zero user-facing `ORP` / `Open Router Platform` strings remain; `src/ui/dist/` rebuilt from source

## Technical, Security & Compatibility (`0.1G`)
- [ ] `CVSTHRA_*` env vars work and legacy `ORP_*` env vars still resolve
- [ ] `X-Cvsthra-*` and legacy `X-Orp-*` headers both accepted
- [ ] Existing `~/.config/orp-cloud` and `orp-gateway` SQLite data preserved without reset
- [ ] `com.orp-gateway.gateway` cleanly unloaded before `com.cvsthra.gateway` starts
- [ ] `orp_session` / `cvsthra_session` continuity verified; Neon `orp_app` role untouched
- [ ] MCP legacy `orp_*` aliases + `cvsthra_*` tools verified
- [ ] `orp-cloud` (Vitest + Bun + Postgres RLS + Playwright) and `orp-gateway` (`pytest` + `ruff` + `vite build`) pass 100%

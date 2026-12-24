# CVSTHRA Distribution & Developer Experience Strategy

- **Python Distribution:** `cvsthra-gateway` on PyPI (with `cvsthra` + `cvsthra-gateway` CLI entrypoints and legacy `orp-gateway` upgrade shim).
- **TypeScript / JS:** `@cvsthra/contracts` (workspace-first in Phase 1A) and future `@cvsthra/sdk`.
- **Containers & Package Managers (Post-Migration):** `ghcr.io/cvsthra/gateway` (or `ghcr.io/cvscharan/cvsthra-gateway` initially), Homebrew tap, and winget/Scoop evaluation.
- **DX Essentials:** Interactive API docs (`/docs`), quickstart (`cvsthra setup` → first `free_first` request), `cvsthra doctor`, and Python/TS/curl/agent examples.

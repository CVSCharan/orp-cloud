# Gate 0.1F.4B.1 — Cross-Repository Interoperability & Compatibility Matrix

- **Scope Rule:** Claim only verified runtime behavior; Phase 1A `@cvsthra/contracts` sync is not yet implemented and is marked `NOT APPLICABLE`.

| Matrix Pair | Auth / Cookies | Headers & MCP | Config / DB / Errors | Result |
| :--- | :--- | :--- | :--- | :--- |
| **Legacy Cloud (`d63e01e`) + Legacy Gateway (`e6e5fc7`)** | `orp_session` + Bearer JWT | `X-Orp-*` + `orp_*` MCP | `orp_app` RLS + `orp-gateway` SQLite | **PASS** (Verified baseline) |
| **Legacy Cloud + Compat Gateway (`961c8d7`)** | Bearer JWT | Accepts `X-Orp-*` & `X-Cvsthra-*`; emits both | `platformdirs` preserved; legacy `ORP_*` env works | **PASS** (`170/170` pytest) |
| **Compat Cloud (`ec44660`) + Legacy Gateway** | Accepts `orp_session` & `cvsthra_session`; logout clears both | Remote MCP `POST /mcp` unchanged | `CVSTHRA_*` > `ORP_*`; Neon `orp_app` & trusted-proxy untouched | **PASS** (`98/98` backend) |
| **Compat Cloud + Compat Gateway** | Dual cookies + CLI `cvsthra-cloud`/`orp-cloud` | Dual headers + `cvsthra_*`/`orp_*` MCP | Zero schema changes; `401`/`403`/`429` error shapes intact | **PASS** |
| **Cloud ↔ Gateway Live Sync / Meta-Router** | — | — | Deferred to **Phase 1A** | **NOT APPLICABLE** |

# CVSTHRA Product & Technical Naming Conventions

| Layer | Legacy (`ORP`) | Target (`CVSTHRA`) | Compatibility Policy (`0.1F`) |
| :--- | :--- | :--- | :--- |
| **Repos** | `orp-gateway`, `orp-cloud` | `cvsthra-gateway`, `cvsthra-cloud` | GitHub rename (preserves history/redirects); defer `studio`/`mobile` repos |
| **Python Pkg / CLI** | `orp_gateway` / `orp-gateway` | `cvsthra_gateway` / `cvsthra` (`cvsthra-gateway`) | Retain `orp-gateway` CLI alias & PyPI upgrade shim |
| **Node / TS Scope** | `@orp/*`, `orp-cloud` | `@cvsthra/*`, `cvsthra-cloud` | Dual-alias CLI binary `cvsthra-cloud` + `orp-cloud` |
| **Env Vars** | `ORP_*` | `CVSTHRA_*` | Precedence: `CVSTHRA_*` > `ORP_*`; log warning if both set with conflicting values |
| **Headers** | `X-Orp-*` | `X-Cvsthra-*` | Accept both (precedence: `X-Cvsthra-*` > `X-Orp-*`); **emit both** `X-Cvsthra-*` & `X-Orp-*` response headers during transition |
| **Gateway Token** | `orp_gw_*` | `cvsthra_gw_*` | Accept existing `.gateway_token` / explicit `GATEWAY_API_KEY`; preserve `0600` |
| **Session Cookie** | `orp_session` | `cvsthra_session` | Precedence: `cvsthra_session` > `orp_session`; OAuth state binds provider/nonce; **logout clears both cookies**; domain cutover preserves `orp.charan-cvs.dev` until controlled re-auth |
| **MCP Tools** | `orp_*` | `cvsthra_*` | Expose `cvsthra_*` + legacy `orp_*` aliases pointing to identical handlers (no duplicate state) |
| **OTel** | `orp-gateway`, `orp.*` | `cvsthra-gateway`, `cvsthra.*` | Emit **one** canonical span per operation (never double-count metrics); keep `orp_app` / historical continuity |
| **Postgres Role** | `orp_app` | **`orp_app` (Unchanged)** | Do **not** rename production Neon role; preserve trusted-proxy IP demo activation gate |

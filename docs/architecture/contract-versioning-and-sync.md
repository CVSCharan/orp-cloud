# Contract Versioning, Sync Protocol & Desktop Auth

- **Target Milestones:** Phase 1 (`orp-cloud` `v0.2.4`, `orp-gateway` `v0.8.0`) & Phase 4 (`orp-desktop` `v0.1.0`)

## 1. `@orp/contracts` Generation Pipeline

Close the verified OpenAPI gaps (`orp-cloud`: `46` routes in `app.ts`+`conversations.ts` vs `13` in `docs.ts`; `orp-gateway`: `47` routes vs `3` `response_model`s) by generating contracts from source:
- **Per-service OpenAPI:** `openapi/cloud.yaml` (from `orp-cloud`) and `openapi/gateway.yaml` (from `orp-gateway` Pydantic `response_model`s).
- **Shared JSON Schemas:** `schemas/provider-account.schema.json`, `routing-profile.schema.json`, `agent-task.schema.json`, `agent-event.schema.json`, `deliberation.schema.json`, `usage-snapshot.schema.json`, `device-registration.schema.json`, `execution-host.schema.json`, `agent-notification.schema.json`, `agent-approval.schema.json`, `mobile-session.schema.json`, `push-subscription.schema.json`, `council-session.schema.json`, `council-policy.schema.json`, `council-decision.schema.json`.
- **Outputs & CI:** Generated TypeScript clients (`Cloud Web`, `orp-desktop`), Python validation checks (`orp-gateway`), and cross-repo compatibility tests.

## 2. Explicit Resource Sync Protocol

Cloud sync is **controlled resource synchronization**, never database replication. Every synced envelope carries:
`{ resource_type, resource_id, revision, updated_at, deleted_at, origin, idempotency_key, payload }`
- **Concurrency & Replay:** Monotonic `revision`, ETag/`If-Match` optimistic concurrency, `deleted_at` tombstones, SSE `Last-Event-ID` replay cursors, and exponential-backoff retries.
- **Authoritative Ownership:**
  - Local API keys / local worktrees → **Gateway**
  - Cloud API keys / team identity / team routing policies / cloud execution control → **Cloud**
  - Personal routing preferences → **User-selected authority**
  - Agent runtime state → **Execution host**
  - Aggregated usage summaries → **Derived from authoritative events**
  - Agent conversation transcripts → **Opt-in policy only** (never synced by default)

## 3. Desktop Native Auth & Local Boundary

- **`orp-desktop` ↔ `orp-cloud`:** OAuth Authorization Code + PKCE (loopback or device flow), short-lived access tokens, rotating refresh tokens, device-level revocation, and OS Keychain storage—separate from browser `orp_session` cookies and `localStorage` (`orp_cloud_jwt`).
- **`orp-desktop` ↔ `orp-gateway`:** Explicit `CORSMiddleware` allowlisting loopback + `tauri://localhost`, replacing the `"local-dev-key-change-me"` default (`src/config.py:48`) with a generated per-install secret.
- **`orp-mobile` (React Native CLI + TypeScript) ↔ `orp-cloud` / Execution Host:** Never connects directly to `127.0.0.1:4000`; pairs via authenticated outbound host connection or Cloud relay. Uses foreground SSE/WebSocket, background APNs/FCM, HTTPS actions with idempotency keys, and OS Keychain/Keystore. **Rule:** a push notification is an alert only, never an authorization token—re-authenticate before privileged actions.

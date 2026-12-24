# ORP Mobile Companion Architecture (`orp-mobile`)

- **Status:** `GATE 0 SPEC` (Implementation gated on Phase 2 Agent Runtime + Phase 5A Remote Connectivity)
- **Stack:** Separate **React Native CLI + TypeScript** repository (iOS & Android), **not** Expo and **not** a miniature mobile IDE.

## 1. Scope & Non-Goals

- **In Scope (`orp-mobile`):**
  - **v0.1 (Phase 5B):** Home dashboard (running tasks, host status, daily spend), Agent Cockpit (task timeline, outputs, errors), `needs_input` / `awaiting_review` approvals, and Provider FinOps/quota monitoring.
  - **v0.2 (Phase 5C):** Diff review (changed files, line comments), task conversations, artifact previews, and multi-host switching.
  - **v0.3 (Phase 5D):** Automation controls, advanced notifications, offline action queue.
- **Explicit Non-Goals:** Never run the Agent Runtime, local LLM proxy, PTY/terminal environment, or full desktop workspace on the phone.

## 2. Connectivity & Real-Time Delivery

- **Never connect directly to `127.0.0.1:4000`:** Mobile pairs with an execution host through an authenticated outbound host connection / Cloud relay via `orp-cloud`. The local Gateway port is never exposed publicly.
- **Foreground:** Authenticated SSE or WebSocket stream with `Last-Event-ID` replay cursors.
- **Background:** APNs (iOS) and Firebase Cloud Messaging (Android) push notifications routed through `orp-cloud`.
- **Actions:** Authenticated HTTPS requests carrying `idempotency_key`s.

## 3. Shared Contracts & Security Rules

`orp-mobile` consumes the exact same `@orp/contracts` schemas as `orp-cloud`, `orp-gateway`, and `orp-desktop`—never a separate task, provider, or notification schema. Required additions to `@orp/contracts`:
- `device-registration.schema.json`
- `execution-host.schema.json`
- `agent-notification.schema.json`
- `agent-approval.schema.json`
- `mobile-session.schema.json`
- `push-subscription.schema.json`

**Mandatory Security Invariants:**
1. **Push notifications are alerts only, never authorization tokens.** The app must re-authenticate against `orp-cloud` before executing any privileged action (approvals, cancellations, host pairing).
2. Store session/device tokens exclusively in OS Keychain (iOS) / Keystore (Android).
3. Respect mobile background lifecycle limits; do not assume a permanently running JS background process.

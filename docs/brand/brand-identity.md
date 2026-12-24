# CVSTHRA — Brand Identity & Visual Direction (Gate 0.1B)

- **Status:** `0.1B EXPLORATION` (3 Logo Concepts Ready for Review — Zero Runtime Changes)
- **Wordmark:** `cvsthra.`
- **Motto:** *Open routing. Unified intelligence.*
- **Positioning:** *Every model. Any provider. One ecosystem.* (Built on the Open Router Platform philosophy.)

---

## 1. Revised Gate 0.1 Roadmap

1. **0.1A — Discovery & Technical Audit** (`DONE` — [`rebranding-audit.md`](./rebranding-audit.md))
2. **0.1B — Brand Strategy & Visual Identity** (`IN REVIEW` — Concept 2 refined transparent master [`concept-2-refined-master.svg`](./brand-concepts/concept-2-refined-master.svg) + mono [`concept-2-refined-mono.svg`](./brand-concepts/concept-2-refined-mono.svg))
3. **0.1C — Design System & UI Audit** (`COMPLETE` — [`design-system-ui-audit.md`](./design-system-ui-audit.md) + [`marketing-experience-audit.md`](./marketing-experience-audit.md))
4. **0.1D — Technical Migration Specification** (`COMPLETE` — [`adr/0002-cvsthra-rebranding.md`](./adr/0002-cvsthra-rebranding.md) + [`rebranding-migration-plan.md`](./rebranding-migration-plan.md))
5. **0.1E — Brand & Migration Approval** (`CONDITIONAL GO — Readiness Corrections`)
6. **0.1F — Repository, Infrastructure & UI Migration (`0.1F.1`–`0.1F.4`)** (`NOT AUTHORIZED`)
7. **0.1G — Visual, Functional & Regression Verification** (`PENDING`)
8. **Resume Phase 1A** (`ON HOLD`)

---

## 2. Proposed Color & Typography System (Unfinalized Proposal)

| Token | Hex | Role |
| :--- | :--- | :--- |
| **Obsidian** | `#09090B` | Primary dark canvas |
| **Graphite** | `#18181B` | Elevated surfaces / cards |
| **Zinc** | `#71717A` | Muted text / secondary borders |
| **Indigo** | `#6366F1` | Primary brand accent / active route indicator |
| **Porcelain** | `#FAFAFA` | Primary light canvas & dark-mode primary ink |

- **UI / Brand Typography:** `Geist`
- **Developer / Code / Metrics Typography:** `Geist Mono`

---

## 3. Three Geometric Logo Concepts (16×16-Safe SVG Masters)

No AI brains, no robot faces, no complex mesh gradients. All three use a `32×32` geometric grid with thick strokes/shapes that stay sharp at `16×16` favicon size:

1. **Concept 1 — Route Prism** ([`brand-concepts/concept-1-route-prism.svg`](./brand-concepts/concept-1-route-prism.svg)): Three incoming provider paths converge into a unified routing bar with an Indigo active node. Emphasizes **multi-provider Meta-Routing**.
2. **Concept 2 — Split-Gate `C`** ([`concept-2-cvsthra-gate.svg`](./brand-concepts/concept-2-cvsthra-gate.svg), refined transparent masters: [`concept-2-refined-master.svg`](./brand-concepts/concept-2-refined-master.svg) & [`concept-2-refined-mono.svg`](./brand-concepts/concept-2-refined-mono.svg)): A geometric `C` monogram built from two parallel execution tracks and an Indigo switch node. **Working preferred direction.**
3. **Concept 3 — Dual-Plane Switch** ([`brand-concepts/concept-3-orchestration-switch.svg`](./brand-concepts/concept-3-orchestration-switch.svg)): Two interlocking directional chevrons (`Porcelain` + `Indigo`) representing **local/cloud failover & agent orchestration**.

---

## 4. Target Centralized `brand/` Layout (For `0.1C`/`0.1F`)

```text
brand/
├── identity/     # logo.svg, logo-light.svg, logo-dark.svg, symbol.svg, wordmark.svg
├── icons/        # favicon.svg, favicon.ico, apple-touch-icon.png, app-icons/
├── products/     # gateway.svg, cloud.svg, studio.svg, mobile.svg
├── social/       # og-image.png (1200x630), github-banner.png
├── tokens/       # colors.json, typography.json, design-tokens.css
└── guidelines.md
```

# Gate 0.1C — CVSTHRA Marketing Experience Audit & Evaluation Criteria

- **Status:** `0.1C EXPLORATION` (Independently Reviewable Workstream — Does **Not** Block Gate 0.1E/0.1F or Phase 1A)
- **Design Principle:** Separate **expressive, memorable marketing** (`cvsthra.charan-cvs.dev`) from the **clean, fast, shadcn-inspired product dashboard**.

## 1. Standalone Prototypes (Zero Production Edits)

| Direction | Prototype File | Creative Focus |
| :--- | :--- | :--- |
| **1. Intelligence in Motion** | [`brand-concepts/prototype-1-intelligence-in-motion.html`](./brand-concepts/prototype-1-intelligence-in-motion.html) | Interactive routing-universe canvas, Free-first / Performance / Local-first simulator, light/dark toggle |
| **2. Infrastructure Blueprint** | [`brand-concepts/prototype-2-infrastructure-blueprint.html`](./brand-concepts/prototype-2-infrastructure-blueprint.html) | Technical editorial layout, hairline precision grid, hybrid topology diagram, honest Shipped / In Dev / Planned badges |
| **3. The Developer Instrument** | [`brand-concepts/prototype-3-developer-instrument.html`](./brand-concepts/prototype-3-developer-instrument.html) | Interactive CLI/router simulator demonstrating `free_first`, `429` idempotent failover, and gated paid fallback |
| **4. The Intelligence Engine (Combined)** | [`brand-concepts/prototype-4-intelligence-engine.html`](./brand-concepts/prototype-4-intelligence-engine.html) | Multi-section editorial homepage combining 3D-perspective routing hero, interactive simulator, real `orp-cloud` screenshots, architecture roadmap, light/dark & mobile layouts |

## 2. Observed Verification (Direction 4 Prototype) & Next Direction (4.1)
- **Playwright Verified (`prototype-4-intelligence-engine.html`):** `0` horizontal overflow across `375, 390, 768, 1024, 1440, 1920px` (dark & light), `0` broken images, `0` console/page errors, theme toggle, interactive simulator (`429` failover), keyboard `Tab` focus, and `prefers-reduced-motion` verified.
- **Direction 4.1 (Independent Non-Blocking Evolution):** Signature 3D brand object, 9-section editorial storytelling (`01 The Intelligence Engine` → `09 Start building`), keeping the product dashboard clean and shadcn-inspired.

## 3. Evaluation Criteria & Performance Budgets
- **Honesty:** Explicitly label **Shipped** (`Gateway v0.7.2`, `Cloud v0.2.3`), **In Development** (`Phase 1A`), and **Planned** (`Studio`, `Mobile`, `Flow`); never fabricate metrics or free-tier guarantees.
- **Accessibility & Motion:** WCAG 2.2 AA contrast, keyboard navigation, semantic landmarks, and full `prefers-reduced-motion` fallbacks.
- **Core Web Vitals & Maintainability:** Lazy-load any future Three.js/R3F scenes, keep LCP `< 2.5s` / CLS `< 0.1`, test responsive viewports (`375px`–ultrawide) via Playwright, and avoid mixing heavy animation libraries into the product console.

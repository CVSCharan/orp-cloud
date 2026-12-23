# Gate 0.1C — Design System & UI Audit (`orp-cloud` & `orp-gateway`)

- **Status:** `0.1C AUDIT COMPLETE` (Read-Only UI Inspection — Zero Runtime Code Modified)
- **Target System:** `@cvsthra` Design System (Obsidian `#09090B`, Graphite `#18181B`, Zinc `#71717A`, Indigo `#6366F1`, Porcelain `#FAFAFA`, `Geist` + `Geist Mono`, 4px grid, Lucide icons, WCAG 2.2 AA).

---

## 1. Audited UI Inventory (Verified)

| Surface | `orp-cloud/web` | `orp-gateway/web` |
| :--- | :--- | :--- |
| **Root & Fonts** | `web/index.html` (`class="dark"`), `web/src/index.css`; no `Geist`/`Geist Mono` font loading | `web/index.html` (`class="dark"`), `web/src/index.css` + `App.css`; no `Geist`/`Geist Mono` font loading |
| **Color Tokens** | Tailwind v4 `@custom-variant dark`; emerald-accent marketing & console | Tailwind v4 `oklch` CSS vars (`--primary: oklch(0.69 0.15 162)` emerald, plus `slate` & `amber` `data-theme` overrides) |
| **Brand Components** | `web/src/components/OrpLogo.tsx` (duplicate), `PlatformFooter.tsx`, `LandingSections.tsx` | `web/src/components/OrpLogo.tsx` (duplicate) |
| **Legacy Branding Count** | **52** occurrences of `ORP` / `Open Router Platform` in `web/src/` | **25** occurrences of `ORP` / `Open Router Platform` in `web/src/` |
| **Accessibility (`aria-label`)** | `43` `aria-label` attributes across `web/src/` | `84` `aria-label` attributes across `web/src/` |
| **Views Audited** | `LandingSections`, `DashboardPage`, `PlaygroundPage`/`WorkspacePage`, `ByokPage`, `UsagePage`, `ConnectionsPage`, `RunnerPage`, `AdminPanel` | `Overview`, `Chat`, `FinOps`, `Models`, `ConnectGuide`, `TopModelInspector`, `ModelCompareDialog`, `PromptOptimizeDialog`, `SettingsDialog`, `HelpDialog` |

---

## 2. Prioritized Findings & Recommendations

| Priority | Finding | Recommendation for `0.1F` |
| :--- | :--- | :--- |
| **P0** | **Duplicated `OrpLogo.tsx` & divergent theme tokens** (`emerald` in Cloud/Gateway vs target `Indigo #6366F1` + `Obsidian/Graphite/Porcelain`) | Centralize SVG masters + `tokens/design-tokens.css` in `brand/` and consume identically in both `web/` apps. |
| **P0** | **77 legacy `ORP` / `Open Router Platform` UI strings** (`52` in Cloud, `25` in Gateway) + prebuilt `orp-gateway/src/ui/dist/` | Replace UI copy cleanly from source; regenerate `src/ui/dist/` via `npm run build` (never patch compiled JS). |
| **P1** | **Missing `Geist` & `Geist Mono` typography** | Add `Geist` + `Geist Mono` font declarations and consistent type scale / 4px spacing tokens. |
| **P1** | **Light/Dark & Contrast Verification (WCAG 2.2 AA)** | Audit `Zinc #71717A` muted text on `#18181B` / `#FAFAFA` surfaces (bump muted text contrast where `< 4.5:1`), and ensure Gateway `slate`/`amber` theme overrides stay accessible. |
| **P2** | **Navigation & Responsive Parity** | Standardize sidebar/header navigation, keyboard focus rings, `prefers-reduced-motion`, and empty/loading skeleton states across Cloud and Gateway. |

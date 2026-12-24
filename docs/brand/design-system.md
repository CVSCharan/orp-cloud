# CVSTHRA Shared Design System (`@cvsthra`)

- **Palette:** Obsidian `#09090B`, Graphite `#18181B`, Zinc `#71717A` (muted text bumped where needed to pass `>= 4.5:1` contrast), Indigo `#6366F1` (primary accent), Porcelain `#FAFAFA`.
- **Typography:** `Geist` (UI/headings) + `Geist Mono` (code, metrics, tokens, terminal).
- **Spacing & Grid:** `4px`-based spacing scale (`4, 8, 12, 16, 24, 32, 48, 64`).
- **Components & Icons:** `shadcn/ui`-inspired primitives + `lucide-react` icons (`1.5px`/`1.75px` consistent stroke).
- **Themes & Motion:** Light, Dark, and System preference; subtle `150–200ms` transitions honoring `prefers-reduced-motion`.
- **Accessibility & Density:** WCAG 2.2 AA contrast & keyboard focus rings, command palette / shortcuts, comfortable & compact developer densities, responsive from mobile (`375px`) to ultrawide.
- **Asset Source of Truth & Sync:** Centralized `brand/` directory (`identity/`, `typography/`, `icons/`, `products/`, `illustrations/`, `motion/`, `social/`, `tokens/`, `manifest.json`, `CHANGELOG.md`, `guidelines.md`) with versioned `manifest.json` + SHA-256 checksum verification in CI across `cvsthra-cloud` and `cvsthra-gateway` (`src/ui/dist/` regenerated via `npm run build`).

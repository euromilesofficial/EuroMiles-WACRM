<!-- Extracted from the documentation portal: ../index.html#doc-architecture-design-system -->

# EuroMilesCRM Design System v1.0.0

The visual and interaction language for every EuroMilesCRM surface. Every page — marketing, product, admin, docs — obeys this document. Deviations require an ADR.

**North star:** the calm precision of Linear, the informational density of Stripe, the composure of Notion, the warmth of Intercom, the discipline of Vercel, the utility of GitHub. Never the generic SaaS look — no purple gradients on white, no stock Inter+Poppins, no interchangeable hero.

---

## 1. Design Principles

1. **Content first, chrome second.** UI recedes; data leads. If a control isn't earning its pixels, delete it.
2. **Confident restraint.** One accent color, one display voice, one motion curve. Repetition builds identity.
3. **Density with air.** High information density is fine — but every dense region must be bordered by generous negative space so the eye can rest.
4. **Deterministic layout.** Grids, gutters, and rhythm are fixed. Nothing floats freely.
5. **Motion has meaning.** Animation clarifies causality (this came from here) or state (this is loading). Never decorative.
6. **Keyboard is a first-class citizen.** Every interactive path must be reachable and completable without a pointer.
7. **Dark mode is not a filter.** Colors, elevation, and contrast are designed twice — once for each theme.
8. **Enterprise feel comes from consistency, not ornament.** No gratuitous gradients, glassmorphism, or emojis in product chrome.

## 2. Color Philosophy

Tokens live in `src/styles.css` under `@theme`; access them via semantic classes (`bg-background`, `text-foreground`, `bg-primary`) — never raw palette classes or hex.

**Palette structure:**

- **Neutral spine (steel):** the app is 85% neutral. A cool near-black paired with a paper-warm white. Neutrals carry structure — borders, dividers, backgrounds, body text.
- **Single accent (teal):** used sparingly for primary actions, active state, focus rings, and links. Never for decoration.
- **Semantic status:** success (emerald), warning (amber), danger (rose), info (sky) — muted, not saturated. Reserved for state, never brand.
- **Chart palette:** 8 hand-picked hues that harmonize with the accent — used only in data viz.

**Contrast rules:**

- Body text ≥ 4.5:1 against its surface (WCAG AA).
- Large text and non-text UI ≥ 3:1.
- Muted text (`text-muted-foreground`) is the floor for readable prose — never lighter.
- Every interactive state (hover, active, focus, disabled) has an explicit token; nothing is faked with opacity.

**Elevation via color, not shadow.** Cards and popovers step up the neutral scale (`bg-card`, `bg-popover`) rather than casting heavy shadows. Shadows are subtle and short-throw.

**Never:**

- Hardcoded hex or `text-white` / `bg-black` in components.
- Rainbow-of-accents. One accent, always.
- Purple-indigo gradient on white — banned by convention.

## 3. Typography Rules

- **Display / headings:** a distinctive geometric sans with real personality (defined by `--font-display`). Set tight (`tracking-tight`), heavy (600–700), and generous in size. Reserved for h1–h3 and hero copy.
- **Body / UI:** a refined humanist sans (`--font-sans`) tuned for on-screen reading at 14–16 px. Weight 400 body, 500 UI labels.
- **Mono:** for code, IDs, and tabular numbers (`--font-mono`). Always `font-variant-numeric:` for numeric columns.

**Scale (12 steps, `2xs` → `7xl`):** modular, not linear. Use tokens, never arbitrary sizes.

**Rules:**

- One h1 per page.
- Never skip heading levels.
- Line-height: 1.15 for display, 1.5 for body, 1.4 for UI labels.
- Max line length ≈ 70ch for prose.
- Numbers in tables, metrics, and money are , always.
- Never use ALL-CAPS as body copy. Reserved for micro-labels ≤ 12 px with wide tracking.
- Never lower opacity to imply hierarchy — use a lighter weight or a muted token.

## 4. Component Rules

Every component obeys:

1. **Composed from tokens.** No hardcoded colors, spacing, or radii. Only design-token classes.
2. **State variants are exhaustive.** Default, hover, active, focus-visible, disabled, loading, error, empty, success — each has a visual answer.
3. **Focus is visible.** `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`. No `outline: none` without a replacement.
4. **Semantic HTML wins.** A button is a `<button>`. A link is an `<a>`. Never `<div onClick>`.
5. **Icon-only controls carry `aria-label`.** Non-negotiable.
6. **Loading has a shape.** Every async surface has a skeleton that mirrors its final layout — never a generic spinner in place of content.
7. **Empty states are opinionated.** Icon + one-line title + one-line description + one primary action. No "no data" strings.
8. **Errors are recoverable.** Message + cause + action. Never a raw stack trace to the user.
9. **Composition over configuration.** Prefer children/slots to prop explosions (> 7 props is a smell).
10. **Every reusable primitive ships:** types, TSDoc, tests, and a design-tokens-only implementation.

**Primary primitives** (already in `src/components/ui/` + `src/shared/components/`): Button, Input, Textarea, Select, Combobox, Checkbox, Radio, Switch, Slider, Badge, Avatar, Tooltip, Popover, Dialog, AlertDialog (ConfirmDialog), Sheet (SideDrawer), DropdownMenu, ContextMenu, Command (Palette), Tabs, Accordion, Table, DataTable, Skeleton, EmptyState, ErrorState, SuccessState, Toast, Breadcrumbs, Pagination, Progress, Separator, Card.

## 5. Accessibility Standards

WCAG 2.2 AA is the floor, not the ceiling.

- **Color contrast** meets AA for text and non-text UI. Verified per token in both themes.
- **Keyboard:** every path reachable by Tab; focus order matches visual order; no keyboard traps outside modal dialogs.
- **Focus rings:** always visible, always token-driven, offset from the element edge.
- **ARIA:** used only where semantics fall short. Never `role="button"` on a `<button>`.
- **Screen readers:** landmarks (`<main>`, `<nav>`, `<header>`, `<footer>`) on every page. One `<main>` per route, rendered in the layout that owns `<Outlet />`.
- **Motion:** every animation respects `prefers-reduced-motion` (already global in `styles.css`).
- **Forms:** every input has a visible label OR an `aria-label`. Errors are announced via `aria-live="polite"`.
- **Icon-only buttons:** `aria-label` required.
- **Tap targets:** ≥ 44×44 px on touch; icon buttons bumped to `min-h-11 min-w-11` when used as primary actions.
- **Skip link** to `#main` on every route.

## 6. Responsive Rules

Mobile-first. Base styles target ≥ 360 px; progressive enhancement at `sm` (640) / `md` (768) / `lg` (1024) / `xl` (1280) / `2xl` (1536).

**Breakpoint intent:**

- `< sm` — single column, edge-to-edge, thumb-reachable primary action.
- `sm – md` — comfortable single column with side padding.
- `md – lg` — two-column layouts unlock; mobile nav drawer replaced by top bar.
- `lg+` — sidebar + content + optional right rail; workspace switcher visible.

**Layout invariants:**

- Header rows with fixed + fluid content: `grid grid-cols-[minmax(0,1fr)_auto]` on mobile, promoted to flex at `sm:`. Text containers get `min-w-0`; icons/avatars get `shrink-0`; single-line headings get `truncate`.
- Full-height layouts use `h-dvh`, never `h-screen`.
- Tables collapse to card lists below `md` — never horizontal-scroll a table on mobile as the default.
- Modals become bottom sheets below `sm`.
- Touch targets ≥ 44 px on any surface reachable by touch.
- Images: explicit `width` / `height` (no CLS); modern formats first (AVIF → WebP → JPEG).

## 7. Animation Rules

One curve, one duration philosophy, one purpose: **clarify state**.

**Durations (tokens):**

- `--duration-fast: 120ms` — feedback (hover, press, toggle).
- `--duration-base: 200ms` — enter/exit for popovers, tooltips, menus.
- `--duration-slow: 320ms` — page transitions, drawer slides, dialog entrance.
- Never exceed 400 ms in product chrome.

**Easings (tokens):**

- `--ease-out` (default): decelerating — objects arrive gently.
- `--ease-in-out`: reserved for looped or reversible motion.
- Never use `linear` for UI motion (only for continuous loaders/progress).

**Rules:**

- Motion clarifies causality: an item enters _from_ where it was invoked (menu drops from its trigger, drawer slides from its edge).
- Only one hero animation per page. Scattered micro-animations feel cheap.
- Skeletons shimmer at low contrast; never pulse aggressively.
- `hover-scale` maxes at 1.03; larger scaling feels toy-like on enterprise UI.
- Respect `prefers-reduced-motion`: replace transforms with opacity fades, disable auto-play.
- Never animate layout-critical properties (`width`, `height`, `top`) — animate `transform` and `opacity`.

## 8. Layout Rules

**Grid:** 12-column, 1440 px max content width, 24 px gutter on desktop, 16 px on mobile.

**Application shell:**

- Left sidebar 264 px (`--sidebar-width`), collapsible to 56 px icon rail.
- Top bar 56 px, sticky, translucent surface (`bg-background/80 backdrop-blur`).
- Content max-width 1200 px, centered when narrower than viewport.
- Optional right rail 320 px for context (activity, details, inspector).
- Footer only on marketing routes; never inside authenticated shell.

**Spacing rhythm:** 4 px base unit. Only these steps: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96. Any other value is a bug.

**Radius rhythm:** `sm 6 · md 8 · lg 12 · xl 16 · 2xl 24`. Inputs and buttons `md`; cards `lg`; modals `xl`. Never `9999px` except on avatars and pill badges.

**Section rhythm on marketing pages:** vertical padding of 96 px desktop / 64 px tablet / 48 px mobile between top-level sections. Consistent, ruler-measurable rhythm — never eyeballed.

**Elevation:** four levels only.

- `elev-0` — flat, on background.
- `elev-1` — cards, table rows on hover.
- `elev-2` — popovers, dropdowns.
- `elev-3` — dialogs, drawers. Each level maps to a specific `--shadow-*` token and a specific surface color step. Never mix.

**Composition patterns:**

- **Metric row** — 3–4 KPI cards, equal width, numbers, one-line label above.
- **Data view** — filter bar → table/board → pagination. Filter bar sticks to top of scroll region.
- **Detail view** — title + status pill + actions → tabbed body (Overview / Activity / Settings) → right rail for meta.
- **Empty first surface** — every module ships with a hand-crafted empty state, never an unstyled blank.

---

## Enforcement

- Design tokens live in one place (`src/styles.css` + `src/shared/config/design-tokens.ts`). ESLint rule bans hex literals and disallowed Tailwind classes (`text-white`, `bg-black`, palette classes, arbitrary spacing).
- Storybook is the visual contract; every primitive has an entry with all state variants.
- Axe + Playwright a11y checks run in CI on the top 10 routes.
- Any new component starts from a primitive and its variants — never a one-off from scratch.

The system is not a suggestion. It's the reason every EuroMilesCRM page looks like it belongs to the same product.

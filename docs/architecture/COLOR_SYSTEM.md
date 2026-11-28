<!-- Extracted from the documentation portal: ../index.html#doc-architecture-color-system -->

# EuroMilesCRM Color System v1.0.0

Enterprise-grade multi-shade token system. Every color the user sees comes from a token — no hex in components, no `text-white`, no palette gymnastics.

**Two layers:**

- **Fixed shade ladders** (theme-independent): `bg-primary-500`, `text-accent-700`, `border-success-200`. Same value under light and dark, like Tailwind's default palette.
- **Semantic tokens** (theme-aware): `bg-primary`, `bg-background`, `text-muted-foreground`. Flip automatically with `.dark`.

Prefer semantic tokens by default. Reach for fixed shades only when a specific chip, chart color, or gradient stop demands it.

---

## Palettes

Each family exposes 11 shades: `50 · 100 · 200 · 300 · 400 · 500 · 600 · 700 · 800 · 900 · 950`.

| Family | Hue | Base | Purpose |
| --- | --- | --- | --- |
| primary | steel 240° | 600 | Brand surface, primary action, brand chrome |
| accent | teal 210° | 500 | Focus rings, links, active state, hero highlights |
| neutral | steel 245° | 500 | Structure — bg, borders, text, dividers |
| success | emerald | 500 | Positive state, confirmations |
| warning | amber | 500 | Caution, non-blocking alerts |
| danger | rose 27° | 500 | Destructive action, errors, blocking alerts |
| info | sky 235° | 500 | Informational hints, tips |

**Utility classes generated:** `bg-{family}-{shade}`, `text-{family}-{shade}`, `border-{family}-{shade}`, `ring-{family}-{shade}`, `from-{family}-{shade}`

---

## Semantic Token Map

Every slot the design system references maps to a concrete token. Change the token, not the callsite.

### Backgrounds & Surfaces

| Slot | Token | Class |
| --- | --- | --- |
| App background | `--background` | `bg-background` |
| Page surface | `--surface` | `bg-surface` |
| Elevated surface | `--surface-elevated` | `bg-surface-elevated` |
| Sunken surface | `--surface-sunken` | `bg-surface-sunken` |
| Card | `--card` | `bg-card` |
| Popover / dropdown | `--popover` | `bg-popover` |
| Muted region | `--muted` | `bg-muted` |

### Sidebar (dark rail in both themes)

| Slot | Token |
| --- | --- |
| Sidebar bg | `bg-sidebar` |
| Sidebar foreground | `text-sidebar-foreground` |
| Sidebar item hover/active | `bg-sidebar-accent` |
| Sidebar item text | `text-sidebar-accent-foreground` |
| Sidebar brand action | `bg-sidebar-primary` |
| Sidebar divider | `border-sidebar-border` |
| Sidebar focus ring | `ring-sidebar-ring` |

### Borders & Focus

| Slot | Token | Class |
| --- | --- | --- |
| Default border | `--border` | `border-border` |
| Strong border | `--border-strong` | `border-border-strong` |
| Input border | `--input` | via `Input` primitive |
| Focus ring | `--ring` | `ring-ring` |

### Interaction States (theme-aware overlays)

| State | Token | Usage |
| --- | --- | --- |
| Hover | `--hover-overlay` | Overlay tint for hoverable rows/menu items |
| Active | `--active-overlay` | Pressed state |
| Disabled | `--disabled` / `-foreground` | Disabled bg + text |

Use them via arbitrary values sparingly, e.g. `hover:bg-[color:var(--hover-overlay)]`, or wire into component variants.

### Status

| Slot | Token | Class |
| --- | --- | --- |
| Success | `--success` / `-foreground` | `bg-success text-success-foreground` |
| Warning | `--warning` / `-foreground` | `bg-warning text-warning-foreground` |
| Danger | `--danger` / `-foreground` | `bg-danger text-danger-foreground` |
| Info | `--info` / `-foreground` | `bg-info text-info-foreground` |

Muted variants for subtle backgrounds: `bg-success-muted`, `bg-danger-muted`, etc.

### Badges (subtle chip variants)

Pair background + foreground — always use both, never mix and match.

```tsx
<span className="bg-badge-success text-badge-success-foreground">Active</span>
      <span className="bg-badge-warning text-badge-warning-foreground">Pending</span>
      <span className="bg-badge-danger  text-badge-danger-foreground">Failed</span>
```

Variants: `neutral · primary · accent · success · warning · danger · info`.

### Presence Dots

`bg-status-online · bg-status-away · bg-status-busy · bg-status-offline`

### Avatars

Hash a stable user id to 0–7 and pick the pair:

```tsx
const idx = (hashCode(user.id) % 8) + 1;
      <span className={`bg-avatar-${idx} text-avatar-${idx}-foreground`}>{initials}</span>
```

Eight hand-tuned hues (teal, violet, rose, amber, emerald, sky, coral, indigo) with pre-verified foreground contrast.

### Charts

Eight fixed chart hues, ordered for perceptual distinction: `bg-chart-1 bg-chart-8`. First slot is the brand accent so single-series charts stay on-brand.

---

## Dark Theme

The `.dark` class on `<html>` flips only the SEMANTIC tokens (background, foreground, surface, primary, accent, muted, border, badge pairs, interaction overlays). The 11-step shade ladders stay identical, so `bg-primary-500` renders the same steel in both themes — this is what makes chart palettes, gradient stops, and reference designs stable across themes.

Contrast is verified per token pair for WCAG AA (4.5:1 body, 3:1 large + non-text UI).

## Light Theme

Default (`:root`). Cool near-white background, deep steel foreground, teal accent. Sidebar remains dark for a Linear-like split.

---

## Rules of Use

1. **Never** hardcode a hex, `rgb()`, `oklch()`, `text-white`, or `bg-black` inside a component. Ever.
2. **Prefer semantic**. `bg-card`, `text-foreground`, `border-border` before `bg-neutral-50`.
3. **Pairs are pairs**. Always render `bg-primary` with `text-primary-foreground`; `bg-badge-success` with `text-badge-success-foreground`. Foregrounds are pre-contrasted.
4. **Muted is a token, not opacity**. Never fake muted text with `text-foreground/60` — use `text-muted-foreground`.
5. **State overlays** (hover/active) tint on top of the surface — they never replace the semantic background.
6. **Charts and avatars** hash to fixed shades so the same entity keeps its color across sessions.
7. **Adding a color** = add the token in `src/styles.css` (both `:root` and `.dark`), map it under `@theme inline`, document it here. Never add it to a component.

The full list of raw tokens lives in `src/styles.css`. The TypeScript surface for JS-driven visuals (charts, SVGs) lives in `src/shared/config/design-tokens.ts`.

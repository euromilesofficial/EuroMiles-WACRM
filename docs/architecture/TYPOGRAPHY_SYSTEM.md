<!-- Extracted from the documentation portal: ../index.html#doc-architecture-typography-system -->

# EuroMilesCRM v1.0.0 — Typography System

Premium, enterprise-grade typography for the entire EuroMilesCRM app. All values are defined as design tokens in `src/styles.css` (`@theme inline` block) and exposed as Tailwind v4 utilities. **Never hardcode font-family, font-size, font-weight, line-height, or letter-spacing** — always use a token or a semantic utility below.

The system is 8-point aligned: every size, line-height, and vertical rhythm value is a multiple of 4px (0.25rem), with major stops at 8px multiples.

---

## 1. Fonts — three roles

| Role | Family | Token | Use for |
| --- | --- | --- | --- |
| Primary | **Inter** | `font-sans`, `font-body` | Body text, UI, forms, tables, chrome |
| Secondary | **Inter** (tight) | `font-heading` | Product headings h1–h6 inside app UI |
| Display | **Space Grotesk** | `font-display` | Marketing hero, big metrics, splash |
| Mono | **JetBrains Mono** | `font-mono` | Code, kbd, tabular numbers, API keys |

All three families are loaded via `<link>` tags in `src/routes/__root.tsx`. Never `@import` a font URL inside `src/styles.css`.

**Rule:** one display font per screen. Never mix Space Grotesk with a third family. Inter carries every product surface; Space Grotesk is reserved for moments of scale (hero, giant metric, empty state).

---

## 2. Type scale (8-pt aligned)

Every size ships with paired line-height and letter-spacing tokens so the utility (e.g. `text-lg`) is already correctly kerned. The `rem` column is the source of truth — the raw `--text-*` custom property declared in `src/styles.css` under `@theme`. All utilities (`text-sm`, `text-body-md`, the `<Text>` primitive) derive their font-size from these variables, so editing a row here means editing exactly one place.

| Token | CSS var | rem | px | line-height | tracking | Typical use |
| --- | --- | --- | --- | --- | --- | --- |
| `text-2xs` | `--text-2xs` | 0.6875 | 11 | 16 (1.45) | +0.02em | Legal, footnote, kbd |
| `text-xs` | `--text-xs` | 0.75 | 12 | 16 (1.33) | +0.01em | Caption, table header, badge |
| `text-sm` | `--text-sm` | 0.875 | 14 | 20 (1.43) | 0 | Body default, form input, nav |
| `text-base` | `--text-base` | 1 | 16 | 24 (1.50) | -0.003em | Body long-form, marketing lede |
| `text-lg` | `--text-lg` | 1.125 | 18 | 27 (1.50) | -0.011em | Emphasized body, subhead |
| `text-xl` | `--text-xl` | 1.25 | 20 | 28 (1.40) | -0.014em | Card title, section lead |
| `text-2xl` | `--text-2xl` | 1.5 | 24 | 32 (1.33) | -0.017em | Panel title |
| `text-3xl` | `--text-3xl` | 1.875 | 30 | 36 (1.20) | -0.019em | Page title (compact) |
| `text-4xl` | `--text-4xl` | 2.25 | 36 | 40 (1.11) | -0.025em | Page title |
| `text-5xl` | `--text-5xl` | 3 | 48 | 52 (1.08) | -0.03em | Hero secondary |
| `text-6xl` | `--text-6xl` | 3.75 | 60 | 64 (1.07) | -0.035em | Hero primary |
| `text-7xl` | `--text-7xl` | 4.5 | 72 | 76 (1.05) | -0.04em | Marketing hero |
| `text-8xl` | `--text-8xl` | 5.25 | 84 | 88 (1.05) | -0.045em | Full-bleed display |
| `text-9xl` | `--text-9xl` | 6 | 96 | 100 (1.04) | -0.05em | Editorial only |

> **Correction (2026-07):** `--text-sm` was previously `0.813rem` (~13px), which broke the 8-pt rhythm and drifted from the Tailwind default. It is now `0.875rem` (14px). Do not restore the old value — the `tests/e2e/typography-tokens.spec.ts` guard will fail if it drifts.

---

## 3. Weights

Use only the tokens below — never a numeric literal like `font-[550]`.

| Token | Weight | Use |
| --- | --- | --- |
| `font-thin` | 100 | Reserved (avoid) |
| `font-extralight` | 200 | Reserved (avoid) |
| `font-light` | 300 | Rare — marketing accent only |
| `font-normal` | 400 | Body default |
| `font-medium` | 500 | Labels, nav items, table cells emphasis |
| `font-semibold` | 600 | Headings, buttons, section titles |
| `font-bold` | 700 | Display, metrics, brand |
| `font-extrabold` | 800 | Hero display only |
| `font-black` | 900 | Never in product |

**Rule:** the product default weight is 400 for body and 500 for labels. Never use 300 or lighter in the product UI — it fails contrast at small sizes.

---

## 4. Line heights

| Token | Value | Use |
| --- | --- | --- |
| `leading-none` | 1.00 | Buttons, badges, single-line rows |
| `leading-tight` | 1.15 | h1–h2, display |
| `leading-snug` | 1.35 | h3–h6, cards |
| `leading-normal` | 1.50 | UI body, tables |
| `leading-relaxed` | 1.65 | Long-form body |
| `leading-loose` | 1.85 | Editorial reading |

---

## 5. Letter spacing

| Token | Value | Use |
| --- | --- | --- |
| `tracking-tighter` | -0.04em | 60px+ display |
| `tracking-tight` | -0.02em | h1–h2 |
| `tracking-snug` | -0.01em | h3, `text-xl` |
| `tracking-normal` | 0 | Default |
| `tracking-wide` | +0.02em | Small caps, buttons xs |
| `tracking-wider` | +0.08em | Section kickers |
|  | +0.16em | Eyebrow labels |

**Rule:** large text needs negative tracking, small uppercase text needs positive tracking. This is baked into every semantic utility below — you rarely need to set tracking manually.

---

## 6. Semantic role utilities

These are the utilities you use in components. They bundle family + size + weight + line-height + tracking so the type stays consistent across the app.

### Display — marketing & hero (Space Grotesk, fluid)

`text-display-2xl` · `text-display-xl` · `text-display-lg` · `text-display-md` · `text-display-sm`

Fluid via `clamp()` — scales between mobile and desktop without breakpoints.

### Heading — product UI (Inter)

`text-heading-h1` · `text-heading-h2` · `text-heading-h3` · `text-heading-h4` · `text-heading-h5` · `text-heading-h6`

One `h1` per page. Prefer semantic elements plus the matching utility.

### Body

`text-body-lg` · `text-body-md` · `text-body-sm` · `text-body-xs`

`text-body-md` is the default reading size (16/26). `text-body-sm` is the default UI size (14/20).

### Label — form + control labels

`text-label-lg` · `text-label-md` · `text-label-sm`

### Caption — meta / helper text (muted)

`text-caption` · `text-caption-sm`

### Eyebrow — uppercase section kickers

`text-eyebrow` — 12px semibold, +0.14em tracking, uppercase, muted.

### Button typography

`text-button-xs` · `text-button-sm` · `text-button-md` · `text-button-lg` · `text-button-xl`

Line-height is `1` on every button so vertical padding is deterministic. Pair with the `--size-button-*` tokens.

### Navigation typography

`text-nav-primary` — top bar links `text-nav-secondary` — sub-nav `text-nav-section` — uppercase group heading

### Sidebar typography

`text-sidebar-brand` — logo wordmark `text-sidebar-section` — group heading (uppercase, muted on dark rail) `text-sidebar-item` — nav row `text-sidebar-badge` — counters (tabular)

### Dashboard typography

`text-metric-xl` (48) · `text-metric-lg` (36) · `text-metric-md` (30) · `text-metric-sm` (24) `text-metric-delta` — 12px semibold, tabular `text-table-header` — 11px uppercase, +0.06em, muted `text-table-cell` — 14px regular, tabular numerals

All metric and table utilities enable `font-variant-numeric:` so digits align in columns.

### Code typography

`text-code-inline` — inline `<code>` with subtle chip background `text-code-block` — code fences and pre blocks `text-code-sm` — small mono captions `text-kbd` — keyboard shortcut chip

### Numeric helpers

`font-numeric-tabular` · `font-numeric-lining` · `font-numeric-slashed` · `font-feature-ligatures`

---

## 7. Responsive typography

Two strategies, use both:

1. **Fluid display** — every `text-display-*` utility uses `clamp()` and scales continuously between the smallest phone and the largest desktop. Use these on hero surfaces. No breakpoint prefixes needed.

2. **Stepped headings** — for product UI, step the utility per breakpoint:

    ```tsx
    <h1 className="text-heading-h2 md:text-heading-h1">Dashboard</h1>
          <p className="text-body-sm md:text-body-md"></p>

    ```

Body text never scales fluidly — it scales in defined steps to preserve line length (measure). Target a measure of 60–75 characters (`max-w-prose` = 65ch).

---

## 8. Rules of use

1. **Never** write `font-[]`, `text-[14px]`, or a hex color for `text-*`. Always use a token utility.
2. **One h1 per page.** Everything else steps down.
3. **`text-wrap: balance`** is already applied to headings via base styles; apply `text-pretty` to body paragraphs for cleaner rag.
4. **Tabular numerals** on every metric, price, count, timestamp, and table number column — either via the semantic utility or `font-numeric-tabular`.
5. **Line-height `1`** on any single-line control (button, badge, tag, nav item). Do not use larger line-heights for those.
6. **Uppercase text needs tracking.** Never uppercase without a `+tracking-*` utility — `text-eyebrow`, `text-nav-section`, `text-table-header`, and `text-sidebar-section` already include it.
7. **Dark on dark, light on light** — always render type over its intended surface token so contrast tokens carry through both themes.
8. **Marketing uses Space Grotesk display; the product uses Inter.** Do not mix the two on the same surface unless the layout is intentionally editorial.
9. **Long-form reading** — use `text-body-md` + `leading-relaxed` + `max-w-prose`. Never let a paragraph exceed 75 characters.

---

## 9. Implementation checklist

- [x] `--font-sans`, `--font-heading`, `--font-display`, `--font-mono` tokens
- [x] 14-step size scale with paired line-height + letter-spacing
- [x] 9-step weight ladder
- [x] 6-step leading + 7-step tracking ladders
- [x] Fluid display utilities (`clamp()`)
- [x] Semantic role utilities (display, heading, body, label, caption, eyebrow, button, nav, sidebar, dashboard, code, kbd)
- [x] Tabular numerals on data views
- [x] Loaded via `<link>` in root route (never `@import` URL in CSS)
- [x] Base styles: antialiasing, feature-settings, `text-wrap: balance` on headings

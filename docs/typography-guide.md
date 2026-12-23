<!-- Extracted from the documentation portal: index.html#doc-typography-guide -->

# Typography Developer Guide

This project ships a single, centralized typography system. Follow this guide when adding or changing text styles.

## Source of truth

- **Tokens & utilities:** `src/styles.css` (font stack, sizes, weights, letter-spacing, `text-heading-*`, `text-body-*`, etc.)
- **React primitives:** `src/components/ui/typography.tsx` (`Heading`, `Display`, `Text`, `Label`, `Caption`, `Eyebrow`, `Code`, `Kbd`, `Prose`)
- **Font:** Inter, loaded via `@fontsource/inter`. No other UI font families.

Never introduce ad-hoc typography CSS (custom `font-family`, `font-size`, `line-height`, or `letter-spacing`) in components. Use the primitives or the utility classes.

## Allowed `font-feature-settings`

Inter is loaded with a **minimal, deterministic** feature set to keep font metrics stable across environments and to keep visual regression baselines valid.

**Allowed globally (set on `html`/`body` in `src/styles.css`):**

| Feature | Purpose |
| --- | --- |
| `"kern"` | Standard kerning. Always on. |
| `"liga"` | Standard ligatures (fi, fl). Always on. |
| `"calt"` | Contextual alternates. Always on. |

**Allowed opt-in (scoped to a specific component, never global):**

| Feature | When to use |
| --- | --- |
| `"tnum"` | Tabular numerals in tables, invoices, metrics, KPI cards, code. |
| `"zero"` | Slashed zero — only alongside `tnum` in dense data/code contexts. |

**Forbidden.** Do not enable these anywhere; they alter Inter's metrics or stylistic set and break the visual regression baselines:

- `"cv01"` `"cv11"` (character variants)
- `"ss01"` `"ss09"` (stylistic sets)
- `"salt"`, `"case"`, `"cpsp"`, `"dlig"`, `"hlig"`
- `"onum"`, `"pnum"`, `"lnum"` (use `tnum` only, and only where justified)

If you think you need one of the forbidden features, open a discussion first — a change here requires re-baselining the whole visual regression suite.

## How to add or change typography

1. **Prefer an existing primitive.** Use `<Heading level>`, `<Display size>`, `<Text variant weight>`, `<Label>`, `<Caption>`, `<Eyebrow>`, `<Code>`, `<Kbd>`, or `<Prose>`.
2. **Need a new variant?** Add it to `src/styles.css` as a `text-*` utility and expose it through the CVA config in `src/components/ui/typography.tsx`. Do not inline the styles in a component.
3. **Need tabular numerals?** Add the Tailwind utility (or a scoped `font-feature-settings: "tnum"`) on the specific element only.

## Verifying changes

Run all of these before opening a PR that touches typography, tokens, or the Inter font loading:

```bash
# 1. Enforces token / utility usage and button uniformity
      bun run scripts/check-button-uniformity.mjs
      bunx vitest run tests/unit/button-uniformity.test.ts

      # 2. Visual regression: 24 typography cells × light + dark = 48 baselines
      bunx playwright test tests/e2e/typography-components-visual.spec.ts
```

The visual suite renders the fixture at `src/routes/dev.typography.tsx`. If you intentionally changed a style:

1. Confirm the diff images under `test-results/` match the intended change.
2. Update baselines: `bunx playwright test tests/e2e/typography-components-visual.spec.ts --update-snapshots`
3. Commit the new PNGs alongside the code change and call out the re-baseline in the PR description.

Tolerance is tight (`maxDiffPixelRatio: 0.005`). Sub-pixel drift usually means a forbidden `font-feature-settings` value slipped in, a non-Inter fallback is being used, or a component bypassed the primitives.

## Quick checklist

- [ ] No new `font-family`, `font-size`, `line-height`, or `letter-spacing` in component files.
- [ ] No `cv0*`, `cv1*`, `ss0*`, `salt`, `case`, `onum`, `pnum`, `lnum` anywhere.
- [ ] New variants live in `styles.css` + `typography.tsx`, not inline.
- [ ] `tnum` (and optionally `zero`) is scoped, not global.
- [ ] Visual regression passes, or baselines were re-generated intentionally.

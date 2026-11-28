<!-- Extracted from the documentation portal: index.html#doc-menu-item-states -->

# Menu Item State Rules

Single source of truth for interactive item states across all menu-like primitives:

- `DropdownMenu` (`src/components/ui/dropdown-menu.tsx`)
- `ContextMenu` (`src/components/ui/context-menu.tsx`)
- `Menubar` (`src/components/ui/menubar.tsx`)
- `Select` (`src/components/ui/select.tsx`)
- `Command` (`src/components/ui/command.tsx`)

All items in these primitives MUST share the same visual state contract. Do not introduce `accent`-based states on menu items — those tokens are reserved for non-menu surfaces (nav highlights, colored chips, etc.).

## State contract

| State | Background | Foreground | Notes |
| --- | --- | --- | --- |
| Default | `transparent` | `text-foreground` | No shadow, no border. |
| Hover | `bg-muted` | `text-foreground` | Pointer-only affordance. |
| Active (pressed) | `bg-muted` | `text-foreground` | Same as hover — no separate "pressed" tone. |
| Focus (keyboard) | `bg-muted` | `text-foreground` | Matches hover; no focus ring inside menus. |
| Selected / highlighted | `bg-muted` | `text-foreground` | Radix `data-[state=open]`, `data-[selected=true]`. |
| Disabled | `transparent` | `text-foreground` at `opacity-50` | `pointer-events-none`, no hover. |
| Destructive item | `bg-muted` | `text-destructive` | Only override is the foreground color. |

Layout, sizing, radius, icon spacing, and typography stay identical to the existing base classes on each primitive's item — this doc governs the **state colors only**.

## Canonical utility

The state contract is encoded once as the Tailwind v4 `@utility menu-item-state` in `src/styles.css`. Every menu-like primitive applies it via its base `className` — do not re-implement the state fragment inline:

```
menu-item-state
```

The utility resolves to:

- `color: var(--foreground)`
- `:hover`, `:active`, `:focus` → `background-color: var(--muted)` (focus also clears the outline)
- `[data-highlighted]`, `[data-state="open"]`, `[data-selected="true"]` → `background-color: var(--muted)` (covers Radix DropdownMenu / ContextMenu / Menubar / Select and cmdk Command)
- `[data-disabled]`, `[data-disabled="true"]` → `pointer-events: none; opacity: 0.5` (both selectors are matched — Radix emits the boolean form, cmdk emits `"true"`)

Primitives may still list `data-[disabled]:pointer-events-none data-[disabled]:opacity-50` alongside the utility for older Radix builds that emit non-boolean disabled attrs; the effective result is the same.

## Disabled behavior

Disabled is a **terminal state**: it wins over hover, active, focus, focus-visible, highlighted, selected, and open. Concretely:

- **Background**: stays `transparent`. The utility never applies `bg-muted` while `[data-disabled]` is set, because the pointer-events block prevents hover/active from firing and keyboard roving skips the item so `data-highlighted` is never applied.
- **Foreground**: keeps `text-foreground`, dimmed by `opacity: 0.5` on the whole row. This dims icons, labels, shortcuts, and indicators together — do not add a second per-child opacity or an alternate disabled color, or icons will double-dim.
- **Pointer**: `pointer-events: none` blocks click/hover/active/focus entirely. Do not re-enable pointer events on disabled items — an interactive disabled item is an accessibility bug.
- **Keyboard**: Radix (`DropdownMenu`, `ContextMenu`, `Menubar`, `Select`) and cmdk (`Command`) both skip disabled items during Arrow/Home/End/typeahead navigation as long as the `disabled` prop is set on the item. Never simulate "disabled" with just an inert `onSelect` — pass the prop so navigation skips it.
- **ARIA**: Radix items set `aria-disabled="true"` automatically from the `disabled` prop; `CommandItem` forwards it explicitly (cmdk otherwise emits only `data-disabled`). Screen readers announce the item as unavailable, and the row is still discoverable in the accessibility tree — do not hide it with `aria-hidden`.

Interaction with the other states:

| Combined state | Result |
| --- | --- |
| Disabled + hover | No `bg-muted`. Pointer events blocked, hover cannot resolve. |
| Disabled + active | No `bg-muted`. Press cannot land; the item never becomes active. |
| Disabled + focus / focus-visible | Not reachable via keyboard (skipped by roving tabindex). If a caller force-focuses one, the ring is suppressed by the utility. |
| Disabled + `data-highlighted` | Radix never sets `data-highlighted` on a disabled item, so this pair does not occur in practice; the utility ignores highlight when disabled is set. |
| Disabled + `data-selected` / `data-state=open` | For Select/SubTrigger a disabled item cannot be selected or opened; if the attribute is somehow present the disabled dimming still wins visually because `bg-muted` on transparent + `opacity: 0.5` reads as disabled. |
| Disabled + destructive | Foreground stays `text-destructive`, still dimmed to `opacity: 0.5`. Do not swap to a separate "disabled destructive" color. |

## Forbidden

- `focus:bg-accent`, `focus:text-accent-foreground`
- `hover:bg-accent`, `hover:bg-[var(--accent)]` (enforced by `scripts/check-hover-accent.mjs`)
- `data-[state=open]:bg-accent`, `data-[selected=true]:bg-accent`
- Any per-item override of the state colors in feature code — style the primitive, not the call site.

## How to change these rules

1. Update the class fragments in the five primitives listed above in the same edit.
2. Update this document's state contract table.
3. Re-run the visual regression suite (`tests/e2e/*-visual.spec.ts`) and refresh baselines only after design sign-off.

## Shared class helper: `menuItemClass()`

Prefer the helper over hand-assembling utility strings. It composes the base structural classes with the `menu-item-state` utility so every consumer inherits identical color, hover/active/focus/focus-visible, selected, and disabled behavior.

```tsx
import { menuItemClass } from "@/lib/menu-item-class";

      // Standard item
      <Item className={menuItemClass("default", className)} />

      // Inset (leading icon column)
      <Item className={menuItemClass(inset ? "inset" : "default", className)} />

      // Checkbox / radio (left indicator)
      <Item className={menuItemClass("indicator", className)} />

      // SubTrigger (chevron slot, data-state=open styling)
      <Trigger className={menuItemClass("subtrigger", inset && "pl-8", className)} />
```

Variants: `default`, `inset`, `indicator`, `subtrigger`. Extra classes passed after the variant are merged via `cn` and win by order.

## CI guard

`scripts/check-menu-item-tokens.mjs` fails the build if any menu-item primitive (`dropdown-menu`, `context-menu`, `menubar`, `select`, `command`, `popover`) or any file importing `menuItemClass` uses forbidden variants:

- `hover:` / `active:` / `focus:` / `focus-visible:` / `aria-selected:` + `bg-accent`, `bg-[var(--accent)]`, `text-accent-foreground`
- `data-[highlighted]:` / `data-[state=open]:` / `data-[selected=true]:` + the same tokens

Run manually with `npm run audit:menu-tokens`. It runs on every `prebuild`.

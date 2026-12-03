<!-- Extracted from the documentation portal: ../index.html#doc-architecture-layout-system -->

# EuroMilesCRM v1.0.0 — Layout System

Every layout, container, sidebar rail, header row, and section rhythm value in the app is a design token defined in `src/styles.css` (`@theme inline`). Never hardcode widths, heights, gutters, or z-index in components — always reference a token or use one of the semantic utilities below.

All values are on an **8-point grid**. The base spacing unit is `0.25rem` (4px); major layout stops are multiples of 8px.

---

## 1. Grid system

- **12-column grid** — `grid-bento` utility. Combine with `col-span-{1..12}`.
- **Auto-fit card grids** — `grid-cards-sm|md|lg` (min 224 / 288 / 352 px).
- **Metrics grid** — `grid-metrics` (auto-fit, min 240 px).
- **Two-pane** — `pane-list-detail` (mobile stacks, ≥lg splits 22rem + 1fr).
- **Three-pane** — `pane-inbox` (folders / list / reader; progressively reveals).
- **Canvas + inspector** — `pane-canvas-inspector` (builder shell).
- **Sub-nav + content** — `pane-subnav-content` (settings, reports sub-modules).

Row of text + fixed widgets: always use `grid-cols-[minmax(0,1fr)_auto]` with `min-w-0` on text and `shrink-0` on icons. `flex-wrap` alone is not sufficient.

## 2. Container sizes

| Utility | Max-width (token) | Use |
| --- | --- | --- |
| `container-narrow` | 640 px (`content-max-sm`) | Settings body, forms |
| `container-prose` | 768 px (`content-max-md`) | Long-form article / legal |
| `container-page` | 1024 px (`content-max-lg`) | Standard product page |
| `container-app` | 1440 px (`content-max-2xl`) | Default app shell |
| `container-dashboard` | 1280 px (`content-max-xl`) | Dashboard / CRM landing |
| `container-wide` | 1920 px (`content-max-3xl`) | Reports, super-admin data walls |
| `container-fluid` | 100% | Canvas / infinite surfaces |

Every container applies responsive inline padding:

- `--gutter-mobile: 16px`
- `--gutter-tablet: 24px` (≥sm)
- `--gutter-desktop: 32px` (≥lg)
- `--gutter-wide: 40px` (≥2xl)

## 3. Sidebar widths

| Token | px | Use |
| --- | --- | --- |
| `--sidebar-width` | 256 | Default expanded sidebar |
| `--sidebar-width-wide` | 280 | Marketing-dense workspaces |
| `--sidebar-width-collapsed` | 68 | Icon-only rail |
| `--sidebar-width-rail` | 48 | Hover peek |
| `--subnav-width` | 216 | Secondary rail (Settings, Reports) |

## 4. Header heights

| Token | px | Use |
| --- | --- | --- |
| `--header-height` | 56 | Primary sticky app header |
| `--subheader-height` | 48 | Filters / tabs row beneath the header |
| `--page-header-height` | 72 | In-page title band |
| `--footer-height` | 56 | App footer (rare) |
| `--commandbar-height` | 44 | Mobile bottom bar |

Sticky rules:

- `sticky-header` — z 30, backdrop-blur, `top: 0`.
- `sticky-subheader` — z 29, `top: var(--header-height)`.
- `sticky-actionbar` — z 20, `bottom: 0`.

## 5. Content widths

Use `content-max-*` tokens for any bespoke max-width. Body reading columns should never exceed 75 characters — use `container-prose` (`max-w-prose` / 65ch is available in Tailwind's default scale).

## 6. Card layouts

| Utility | Padding (token) | Use |
| --- | --- | --- |
| `card-p-xs` | 12 px | Compact list rows |
| `card-p-sm` | 16 px | Toolbar cards |
| `card-p-md` | 24 px | Default surface card |
| `card-p-lg` | 32 px | Feature card |
| `card-p-xl` | 40 px | Marketing hero card |

Cards use `bg-card`, `border-border`, `rounded-control`, `shadow-sm` (elevation-sm). Nested cards drop the shadow.

## 7. Section layouts

Vertical rhythm utility ladder:

| Utility | Padding block | Use |
| --- | --- | --- |
| `section-sm` | 32 px | In-app section spacer |
| `section-md` | 48 px | Panel |
| `section-lg` | 72 px | Marketing section |
| `section-xl` | 96 px | Marketing hero |
| `section-2xl` | 128 px | Full-bleed landing band |

## 8. Spacing rules

- Every gap, padding, margin snaps to 4px multiples; use Tailwind's `p-1..96` / `gap-1..96` scale.
- Grid gaps: `grid-gap-xs 8` / `sm 12` / `md 16` / `lg 24` / `xl 32`.
- Vertical stack default: `space-y-4` (16 px) for form rows, `space-y-6` (24 px) for section groups, `space-y-8` (32 px) for page-level stacks.
- Never mix pixel and rem raw values — always a token.

## 9. Sticky components

| Element | Utility | z-index |
| --- | --- | --- |
| App header | `sticky-header` | 30 |
| Sub-header (filters/tabs) | `sticky-subheader` | 29 |
| Action bar (bottom) | `sticky-actionbar` | 20 |
| Command palette overlay | via `--z-command` | 100 |
| Toasts | via `--z-toast` | 80 |

Z-index ladder tokens: `--z-base 0`, `--z-raised 10`, `--z-sticky 20`, `--z-header 30`, `--z-drawer 40`, `--z-overlay 50`, `--z-modal 60`, `--z-popover 70`, `--z-toast 80`, `--z-tooltip 90`, `--z-command 100`.

## 10. Responsive breakpoints

| Alias | Min-width | px | Notes |
| --- | --- | --- | --- |
| xs | 24rem | 384 | Small phone |
| sm | 40rem | 640 | Phone landscape / small tablet |
| md | 48rem | 768 | Tablet portrait |
| lg | 64rem | 1024 | Tablet landscape / laptop |
| xl | 80rem | 1280 | Desktop |
| 2xl | 96rem | 1536 | Wide desktop |
| 3xl | 120rem | 1920 | Ultra-wide (super-admin walls) |

Rules:

- **Mobile-first.** Start every component at the smallest breakpoint and step up.
- **Sidebar** hides below `lg`; use `MobileNav` (drawer) instead.
- **Three-pane** collapses to two panes at `xl-`, one pane at `md-`.
- **Tables** collapse to card lists below `md` (see `DataTable`).
- **Modals** become bottom sheets below `sm`.
- **Height**: use `100dvh` (`h-app`, `min-h-app`) — never `100vh` on mobile.

---

## 11. Reusable layouts

Each layout in `src/shared/layouts/` is a thin, token-only wrapper composed from the primitives (`Container`, `Section`, `ListDetail`, `ThreePane`, `CanvasInspector`, `SubnavContent`).

| Layout | Use case | Shape |
| --- | --- | --- |
| `AuthLayout` | Sign-in, sign-up, recovery, verify | Centered card OR split hero |
| `DashboardLayout` | Analytics / home | Title + filters + metrics + body |
| `CRMLayout` | Contacts, deals, tickets | Two-pane (list + detail) |
| `InboxLayout` | Messaging, notifications, mail | Three-pane (folders + list + reader) |
| `SettingsLayout` | Account, workspace, billing | Sub-nav + narrow content column |
| `ReportsLayout` | Data walls, analytics deep-dive | Wide container + sticky filters |
| `MarketingLayout` | Public marketing pages | Full-width sections, hero-optimised |
| `AutomationLayout` | Visual builder, workflow editor | Toolbar + canvas + inspector |
| `AdminLayout` | Org / workspace admin | Wide container + filter bar + table |
| `SuperAdminLayout` | Platform operator surfaces | Elevated-privilege banner + wide grid |

### Mobile / Tablet / Desktop

The layouts are one system across all form factors. Behavior per breakpoint:

- **Mobile (<md)**: sidebar → drawer, three-pane → single pane, cards stack, tables collapse to lists, modals become bottom sheets, tap targets ≥44 px.
- **Tablet (md–lg)**: two panes, expanded filters row, sidebar still drawer.
- **Desktop (≥lg)**: full sidebar, all panes visible, hover states enabled.

---

## 12. Rules of use

1. **Never** hardcode a pixel or rem value for width, height, gutter, sidebar, or z-index — always a token or utility.
2. **One `h1` per page.** Layout headers already render the `h1` — do not add another inside the body.
3. **Use `dvh`, not `vh`.** Mobile browsers change viewport height when the URL bar collapses; `dvh` respects that.
4. **Row containing text + widget**: `grid-cols-[minmax(0,1fr)_auto]` + `min-w-0` + `shrink-0` + `truncate`.
5. **Sticky headers stack**: header (30) → subheader (29) → filters may sit inside subheader. Do not create a third sticky row.
6. **Reports and super-admin** use `container-wide` (up to 1920 px). Everything else caps at 1440 px.
7. **Card padding matches card weight**: dense list rows use `card-p-xs`, feature cards `card-p-lg`, marketing cards `card-p-xl`.

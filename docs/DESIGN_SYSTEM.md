# Aurora Design System & Per-School Branding

The whole UI is driven by a school's **branding** record. Change it in
**Administration → Branding Studio** (`/settings/branding`) and every page restyles live; press
**Save for everyone** to apply it school-wide.

## How it fits together

| Layer | File | Role |
|---|---|---|
| Model + presets | `src/app/core/theme/branding.model.ts` | `SchoolBranding` type, defaults, 8 one-click looks, font list |
| Engine | `src/app/core/services/theme.service.ts` | Loads `/branding`, caches it, writes CSS variables + `data-*` attributes on `<html>`, live preview |
| Visual layer | `src/styles/aurora.scss` (imported **last** in `styles.scss`) | Tokens and restyled shared classes: `.btn`, `.card`, `.stat-card`, `.data-table`, forms, modals, badges, empty states |
| No-flash paint | `src/index.html` inline script | Applies cached colours/mode before Angular boots |
| Backend | `nestjs: src/modules/branding/*` | `GET/PUT/DELETE /branding`, public `GET /branding/public/:code` |

### Brand inputs → tokens
`--brand`, `--brand-2`, `--on-brand` (auto contrast), `--success-base`, `--warning-base`, `--danger-base`,
`--glass-strength`, `--glass-blur`, `--font-sans`, `--font-heading`, `--font-scale`.
Attributes: `data-radius` (sharp|soft|round), `data-density` (compact|comfortable|spacious),
`data-bg` (aurora|mesh|grid|plain), `data-sidebar` (glass|solid|brand), `data-motion`, and `.dark`.

**Rule for new code:** never hard-code colours. Use `var(--brand)`, `var(--brand-soft)`, `var(--text-*)`,
`var(--bg-*)`, `var(--border-color)`, `var(--radius-*)`, `var(--shadow-*)`. For tints use
`color-mix(in srgb, var(--brand) 12%, transparent)`.

## Shared building blocks

| Component | Use |
|---|---|
| `<app-icon name="students" [size]="20" />` | Line icon set (`shared/components/icon.component.ts`). Use instead of emojis. |
| `<app-smart-table>` | Server-paged table for large data: debounced search, filters, sort, column chooser, density, selection, CSV export (streams up to 50k rows), mobile cards. Example: `features/users/user-list.component.ts`. |
| `<app-report-shell>` | Branded, print-ready document: letterhead, meta grid, signatures, watermark, paper size. Example: `features/results/report-card.component.ts`. |
| `<app-command-center>` | Dashboard hero with the school's one-click action dock. |
| Command palette (Ctrl/⌘ K) | Quick actions, pages, and live record search via `GET /search`. |
| Quick actions | `core/constants/quick-actions.ts`. Schools choose and order them in Branding Studio; permissions filter per person. |

Utility classes: `.glass`, `.seg` (segmented control), `.switch` + `.switch-input`, `.chip`, `.kbd`,
`.text-gradient`, `.tone-*` + `.tone-chip`, `.au-rise`, `.au-stagger`.

### Smart table quick start
```ts
columns: SmartColumn[] = [
  { key: 'name', label: 'Name', type: 'person', sortKey: 'firstName', value: r => `${r.firstName} ${r.lastName}` },
  { key: 'status', label: 'Status', type: 'badge', tone: r => r.isActive ? 'success' : 'neutral' },
];
```
```html
<app-smart-table endpoint="/students" storageKey="students" [columns]="columns" [filters]="filters" [actions]="actions" />
```
The endpoint must accept `page`, `limit`, `search` and optionally `sortBy`/`sortOrder` plus your filter keys
(the backend `ValidationPipe` rejects unknown query params, so add new keys to the query DTO).

## What schools can customise
Identity (name, tagline, logo → favicon, login welcome, own login link `/auth/login?school=CODE`), colours
(primary, accent, status), default light/dark and whether people may switch, fonts and text size, corners,
density, glass, background, sidebar style, slim sidebar, rows per page, quick actions (choose and order),
modules to hide, report letterhead style, logo, watermark, signatures, footer and paper size.

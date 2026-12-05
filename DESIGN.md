# Wrangler Design System

Derived from the finished **Wrangler** workbench (`frontend/src/index.css` and `frontend/src/components/`). Wrangler is an **Operate**-mode web application, desktop-first but responsive down to 375px phones, pairing **Cartographic Survey Sheet** (light default) with **Dark-Room Data Bench** (dark toggle).

## Visual Direction & Themes

Both themes share identical layout topology, `32–36px` compact row rhythm, `1px` structural hairlines, and `150ms` state-only transitions. Theme state persists in `localStorage` (`wrangler-theme`) and applies via `data-theme="light" | "dark"` on `<html>`.

### Color Tokens (`frontend/src/index.css`)

| Role | CSS Variable | Light (`Cartographic Survey Sheet`) | Dark (`Dark-Room Data Bench`) | Usage |
| :--- | :--- | :--- | :--- | :--- |
| Shell background | `--ms-shell-bg` | `#0f292e` | `#0a0e14` | Top 56px navigation header |
| Shell border | `--ms-shell-border` | `#1a3f46` | `#1e2631` | Shell dividers & pill borders |
| Shell foreground | `--ms-shell-fg` | `#f1f7f6` | `#e6edf3` | Brand mark, completed steps, utility icons |
| Shell muted | `--ms-shell-muted` | `#9eb9bd` | `#8b949e` | Inactive step labels |
| Shell pill / active | `--ms-shell-pill` / `--ms-shell-pill-active` | `#183d44` / `#0d7a6f` | `#161b22` / `#1d3649` | Step pills and header buttons |
| Ground | `--ms-ground` | `#f7f9f8` | `#0d1117` | Main workspace canvas & input wells |
| Surface | `--ms-surface` | `#ffffff` | `#161b22` | Cards, rails, mapping tables, JSON panels |
| Subtle surface | `--ms-surface-subtle` | `#eef3f1` | `#1c222b` | Table headers, secondary buttons, footer bars |
| Border / strong | `--ms-border` / `--ms-border-strong` | `#dce4e1` / `#c2cfca` | `#262c36` / `#374151` | 1px structural hairlines & input outlines |
| Primary text | `--ms-fg` | `#112224` | `#e6edf3` | Headings, cell values, labels (≥ 4.5:1) |
| Muted text | `--ms-fg-muted` | `#4a6063` | `#919ca8` | Descriptions, column headers, row counts (≥ 4.5:1) |
| Primary action | `--ms-primary` / `--ms-primary-fg` | `#0d7a6f` / `#ffffff` | `#38bdf8` / `#082032` | Primary CTAs, active tabs, focus rings |
| Primary hover / soft | `--ms-primary-hover` / `--ms-primary-soft` | `#0a635a` / `#e3f4f1` | `#7dd3fc` / `#122a3a` | Hover fills & active row tints |
| Success | `--ms-success` / `--ms-success-soft` | `#0e7a4b` / `#e6f5ee` | `#34d399` / `#0f2922` | Auto-matched profiles, valid rows, live coerced values |
| Warning | `--ms-warning` / `--ms-warning-soft` | `#b45309` / `#fef3c7` | `#fbbf24` / `#2e240e` | New/missing vendor columns, drift notices |
| Danger | `--ms-danger` / `--ms-danger-soft` | `#c81e1e` / `#fde8e8` | `#f87171` / `#311619` | Coercion/required errors, delete actions |
| On status | `--ms-on-status` | `#ffffff` | `#082032` | High-contrast text/icons on solid status fills (`--ms-success`, `--ms-warning`) |

### Browser Surfaces
- Text selection uses `--ms-selection-bg` / `--ms-selection-fg`.
- Input carets use `--ms-primary`.
- `:focus-visible` renders a `2px solid var(--ms-focus-ring)` outline with `2px` offset across all interactive controls.

## Typography & Density

- **UI Sans**: `"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` — fixed scale (`text-lg` 18px page headings, `text-sm` 14px primary inputs, `text-xs` 12px controls/labels, `text-[11px]` uppercase tracked table headers).
- **Data Monospace (`.ms-mono`)**: `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace` with `font-variant-numeric: tabular-nums` — reserved strictly for dot-paths, row numbers, cell previews, and JSON payloads.
- **Row Rhythm**: Compact `32–36px` data rows with `1px` borders and `12–16px` panel gutters for high-density spreadsheet inspection; row rhythm is kept at every viewport width.

## Core Layout & Component Patterns

1. **Top Shell (`HeaderShell.tsx`)**: Committed shell (`56px` single row from `md`; two rows on phones) housing the bespoke SVG grid-to-arrow mark, `Wrangler` title, segmented **Tool Switcher** (`Excel → JSON` | `JSON Compare` with `aria-pressed`), clickable 4-step horizontal stepper (`1. Target Schema → 2. Upload & Tables → 3. Map Fields → 4. Preview & Export`) and `Next Step` primary CTA (both hidden when **JSON Compare** is active), and theme toggle button. Step buttons always carry the full `N. Label` as `aria-label` and `title`, whatever is visible.
2. **Left Context Rail (`ResponsiveRail.tsx`; `256px` Step 1, `256px` at `lg` / `288px` at `xl` Steps 2–3)**: Hosts saved **Target Schemas** (Step 1), uploaded **Source Files** & worksheet toggles (Step 2), and active **Source Tables** + **Source Columns** with amber `New` drift badges (Step 3). Inline at `lg`+; a slide-over drawer below (see Responsive Behavior).
3. **Step 3 Dual Mapper (`MapFieldsStep.tsx` + `JsonTreeMapper.tsx` + `ProfileMatchBar.tsx`)**:
   - Auto-match **Mapping Profile** banner (`XX% header overlap`, one-click Apply, `New` / `Missing` column pills, Save/Update/Import/Export).
   - Accessible segmented toggle between **Table Pipeline** (default inline rule chain + Row 1 sample preview) and **JSON-Tree** (indented JSON tree with line numbers, inline selectors, transform pills, and live coerced values).
4. **Step 4 Validation, Export & Handoff (`PreviewExportStep.tsx` + `PreviewSummaryBar.tsx` + `Step4SendToCompareControl.tsx`)**: Summary metrics (`Valid`, `Invalid`, `Ignored`), `All rows` / `Invalid rows only` / `Ignored rows` filter tabs, paginated **Output Records** and **Ignored Rows** tables with inline error highlights and live rule/row restoration, live syntax-highlighted JSON preview (`Pretty | Minified`), `Include with null fallback` vs. `Skip invalid rows` toggle, `Copy to Clipboard`, `Download .json`, and the grouped **`Send to JSON Compare`** split control (smart target indicator `→ A` / `→ B` plus explicit `Baseline (A)` and `Comparison (B)` buttons).
5. **JSON Compare Workspace (`JsonCompareStep.tsx` + subcomponents)**:
   - **Control & Sort Bar (`JsonCompareToolbar.tsx` + `JsonCompareSortBar.tsx`)**: `Ignore key order` checkbox, `Swap A ↔ B` button, conditional **Array Path** selector (for wrapper objects), **Compare Key** selector, `ASC | DESC` segmented toggle, `Match records by key` checkbox, and `Apply Sort to Editors`.
   - **Dual JSON Editors (`JsonEditorPane.tsx` + `JsonEditorPaneToolbar.tsx`)**: Two-column (stacked below `lg`) **Baseline JSON** (`A`) and **Comparison JSON** (`B`) panes with file upload & drag-and-drop (20 MB limit), filename badge, `Empty | Valid JSON | Invalid JSON` status pill, inline syntax/file error banner, and `Upload .json` / `Format` / `Minify` / `Sort Keys` / `Clear` actions.
   - **Comparison Summary Strip (`JsonCompareSummaryBar.tsx`)**: Live verdict pill (`Data is identical` in `--ms-success-soft` vs. `N record(s) have differences` in `--ms-warning-soft`), `Same` / `Changed` / `Added` / `Removed` counters, `duplicate keys` / `missing keys` warning pills, 64-level depth alert, and `All | Changes Only | Identical` filter pills.
   - **Diff Results & Exports (`JsonDiffResultsPane.tsx` + `JsonDiffRecordTable.tsx` + `JsonSortedSideBySideView.tsx` + `JsonCompareExportControls.tsx`)**: Segmented toggle between the 50-record paginated **Record Diff Table** (reusing `TablePaginationBar.tsx`, displaying `Compare Key`, `Status`, `DUPLICATE KEY`/`MISSING KEY` pills, and field diffs) and syntax-highlighted **Sorted Side-by-Side JSON** (with truncation guard for large payloads), paired with `Copy Diff Report JSON`, `Download Diff Report JSON`, `Download Sorted Baseline JSON`, and `Download Sorted Comparison JSON`.

## Responsive Behavior

Tailwind default breakpoints (`sm` 640, `md` 768, `lg` 1024, `xl` 1280). Desktop remains the reference layout; narrower viewports reflow rather than hide capability. No viewport from 375px to 1920px scrolls the page horizontally — wide data (raw grids, mapping tables, JSON) scrolls inside its own card instead.

| Area | `xl`+ (≥1280) | `lg` (1024–1279) | `md` (768–1023) | Below `md` (phones) |
| :--- | :--- | :--- | :--- | :--- |
| Header stepper | All steps show full labels | Active step labelled; others show number only (`✓` when complete) | Same, wordmark hidden | Stepper moves to a full-width second row; active step fills remaining width |
| `Next Step` CTA | Icon + label | Icon + label | Icon + label | Arrow icon only (label kept as `sr-only`) |
| Left Context Rail | Inline | Inline | Slide-over drawer | Slide-over drawer |
| Step 4 panes | Side by side (7 / 5 columns), each scrolls internally | Same | Stacked, each `min(70vh, 40rem)` tall; page scrolls | Same |

- **Rail drawer (`ResponsiveRail.tsx`)**: Below `lg`, a slim toggle bar above the workspace shows the rail name, item count, and (Step 3) the active **Source Table**. Opening slides the rail in from the left over a 45% black scrim, moves focus to its first control, and shows a close button beside it; scrim click, the close button, or `Escape` closes it and returns focus to the toggle. The drawer is `visibility: hidden` while closed so it never takes tab focus; visibility flips instantly on open and is delayed until the 200ms slide-out ends on close.
- **Content widths**: Step 1 editor caps at `max-w-4xl`; Step 2 workspace caps at `96rem` so raw grids use wide monitors. Main gutters are `16px` below `md`, `24px` from `md`.
- **Minimum-width content**: Step 3 **Table Pipeline** table and **JSON-Tree** lines hold a `40rem` minimum and scroll horizontally inside their card rather than collapsing columns.
- **Wrapping bars**: Map Fields header bar, Output Records pane header, Step 4 summary bar, and JSON Compare toolbars use `flex-wrap` so controls drop to a new line instead of overflowing.

## Accessibility Baseline

- WCAG AA contrast ratios (≥ 4.5:1 body/label text) verified across both light and dark token sets.
- Semantic landmarks (`<header>`, `<nav aria-label="Workflow steps">`, `<aside>`, `<main>`, `<section aria-label="...">`), `aria-current="step"`, `role="group"` + `aria-pressed` segmented controls, explicit form labels (`htmlFor` / `aria-label`), `role="alert"` / `role="status"` live regions, native `<button type="button">` controls, and keyboard-accessible tables and editors throughout.

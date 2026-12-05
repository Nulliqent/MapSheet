---
name: Wrangler
description: Precision tabular-to-JSON workbench — Cartographic Survey Sheet by day, Dark-Room Data Bench by night.
colors:
  shell-teal: "#0f292e"
  shell-border: "#1a3f46"
  shell-fg: "#f1f7f6"
  shell-muted: "#9eb9bd"
  shell-pill: "#183d44"
  shell-pill-active: "#0d7a6f"
  cool-paper: "#f7f9f8"
  panel-white: "#ffffff"
  sage-mist: "#eef3f1"
  survey-hairline: "#dce4e1"
  survey-hairline-strong: "#c2cfca"
  survey-ink: "#112224"
  survey-ink-muted: "#4a6063"
  survey-teal: "#0d7a6f"
  survey-teal-deep: "#0a635a"
  survey-teal-soft: "#e3f4f1"
  matched-green: "#0e7a4b"
  matched-green-soft: "#e6f5ee"
  drift-amber: "#b45309"
  drift-amber-soft: "#fef3c7"
  error-red: "#c81e1e"
  error-red-soft: "#fde8e8"
  selection-mint: "#ccebe5"
  darkroom-shell: "#0a0e14"
  darkroom-shell-border: "#1e2631"
  darkroom-shell-pill-active: "#1d3649"
  obsidian: "#0d1117"
  graphite: "#161b22"
  graphite-raised: "#1c222b"
  darkroom-hairline: "#262c36"
  darkroom-hairline-strong: "#374151"
  darkroom-ink: "#e6edf3"
  darkroom-ink-muted: "#919ca8"
  sky-cyan: "#38bdf8"
  sky-cyan-light: "#7dd3fc"
  sky-cyan-soft: "#122a3a"
  sky-cyan-ink: "#082032"
  darkroom-green: "#34d399"
  darkroom-green-soft: "#0f2922"
  darkroom-amber: "#fbbf24"
  darkroom-amber-soft: "#2e240e"
  darkroom-red: "#f87171"
  darkroom-red-soft: "#311619"
typography:
  headline:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: "28px"
  title:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: "20px"
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  label:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
  table-header:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: "16px"
    letterSpacing: "0.05em"
  data:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
    fontFeature: "tnum"
rounded:
  sm: "4px"
  md: "6px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  button-primary:
    backgroundColor: "{colors.survey-teal}"
    textColor: "{colors.panel-white}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 10px"
    height: "28px"
  button-primary-hover:
    backgroundColor: "{colors.survey-teal-deep}"
  button-secondary:
    backgroundColor: "{colors.sage-mist}"
    textColor: "{colors.survey-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
  input:
    backgroundColor: "{colors.cool-paper}"
    textColor: "{colors.survey-ink}"
    typography: "{typography.data}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "28px"
  segmented-option-active:
    backgroundColor: "{colors.panel-white}"
    textColor: "{colors.survey-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
  step-pill-active:
    backgroundColor: "{colors.shell-pill-active}"
    textColor: "{colors.panel-white}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
  status-pill-error:
    backgroundColor: "{colors.error-red-soft}"
    textColor: "{colors.error-red}"
    typography: "{typography.data}"
    rounded: "{rounded.sm}"
    padding: "2px 6px"
  status-pill-drift:
    backgroundColor: "{colors.drift-amber-soft}"
    textColor: "{colors.drift-amber}"
    typography: "{typography.data}"
    rounded: "{rounded.sm}"
    padding: "2px 6px"
---

# Design System: Wrangler

## Overview

**Creative North Star: "The Survey Sheet"**

Wrangler is an Operate-mode desktop workbench for turning messy vendor `.xlsx` workbooks into trusted JSON. It reads like a surveyor's field sheet: a committed deep slate-teal shell over cool paper, ruled with 1px hairlines, where every number sits on a tabular grid and every state has one unambiguous colour. The light default is the **Cartographic Survey Sheet**; the dark toggle is the **Dark-Room Data Bench**, an obsidian-graphite bench lit by sky-cyan. Both themes share identical topology, density and behaviour; only the light changes.

Density is the point. Rows run 32–36px, panels gutter at 12–16px, and type steps down to 11px tracked headers so a full worksheet and its mapping fit in one desktop viewport; narrower screens reflow without losing that density. Expression lives in precise details (the grid-to-arrow mark, ruled tables, tabular numerals, semantic pills) rather than in decoration. It refuses generic grey SaaS forms and opaque multi-modal mapping wizards.

**Key Characteristics:**
- Committed dark shell (56px) over a quiet paper or obsidian workspace.
- 1px hairline structure everywhere; flat surfaces, no decorative depth.
- Monospace with tabular numerals for data only: dot-paths, row numbers, cell values, JSON.
- Strict semantic states: green matched/valid, amber new/missing/unconfirmed, red coercion/required errors.
- 150ms colour-only state transitions; nothing animates for show.

## Colors

Two complete palettes on one set of `--ms-*` custom properties in `frontend/src/index.css`, switched by `data-theme` on `<html>`; light tokens carry the plain names, dark tokens the `darkroom-` / obsidian / graphite / sky-cyan names.

### Primary
- **Survey Teal** (light): primary CTAs, active tabs and segments, focus rings, the active step pill. **Survey Teal Deep** is its hover; **Survey Teal Soft** tints selected rows and active rails.
- **Sky Cyan** (dark): the same roles on the Dark-Room bench, with **Sky Cyan Ink** as the text on its fills and **Sky Cyan Light** as hover.

### Neutral
- **Shell Teal / Darkroom Shell**: the 56px top shell only, with its own border, foreground, muted and pill tokens.
- **Cool Paper / Obsidian**: workspace ground and input wells.
- **Panel White / Graphite**: cards, rails, mapping tables, JSON panels.
- **Sage Mist / Graphite Raised**: table headers, secondary buttons, footer bars, segmented-control trays.
- **Survey Hairline / Darkroom Hairline** (and their `-strong` variants): 1px structure and input outlines.
- **Survey Ink / Darkroom Ink** and their `-muted` variants: text, all at ≥ 4.5:1 on their grounds.

### Status
- **Matched Green**: auto-matched profiles, valid rows, live coerced values, "Data is identical".
- **Drift Amber**: new/missing vendor columns, unconfirmed merged regions, drift notices.
- **Error Red**: coercion and required-field errors, invalid rows, delete actions.
- Each has a `-soft` tint for row and banner fills; `--ms-on-status` is the text colour on solid status fills.

### Named Rules
**The One Meaning Rule.** Green, amber and red mean matched, needs-confirmation and error, everywhere and in both themes. Never use a status hue for decoration or branding.

**The Hairline Rule.** Structure is drawn with `--ms-border` at 1px. Bare `border` / `divide-*` utilities resolve to it in the base layer, never to `currentColor`; any coloured rule is set explicitly and must carry a state.

## Typography

**UI Font:** Inter (with -apple-system, BlinkMacSystemFont, Segoe UI)
**Data Font:** JetBrains Mono (with ui-monospace, SFMono-Regular, Menlo), `tabular-nums`

**Character:** A neutral workhorse sans for controls and prose, paired with a monospace that carries everything a user might compare column-to-column.

### Hierarchy
- **Headline** (600, 18px, 28px): page/step headings such as "Edit Target Schema".
- **Title** (600, 14px, 20px): panel and table titles, rail item names.
- **Body** (400, 14px, 20px): primary inputs and descriptive copy.
- **Label** (500, 12px, 16px): buttons, segmented options, field labels, helper text.
- **Table Header** (600, 11px, 0.05em tracking, uppercase): column headers and rail section labels.
- **Data** (JetBrains Mono 400, 12px; 10–11px in pills and dense grids): dot-paths, row numbers, cell previews, JSON.

### Named Rules
**The Data-Only Mono Rule.** `.ms-mono` is reserved for values a user reads as data. Never use monospace as a "technical" costume on labels or prose.

## Layout

Edge-to-edge, desktop-first workbench: a 56px top shell, a 288px left context rail (256px at 1024–1279px) (saved Target Schemas in Step 1, Source Files and worksheet toggles in Step 2, Source Tables and Source Columns in Step 3), and a full-height main workspace hosting the active step's editor, table and live preview. JSON Compare drops the rail and splits the workspace into two equal editor columns.

Rhythm is compact: 32–36px data rows, 28px controls, 4/8/12/16px spacing steps, 12–16px panel gutters.

### Responsive Behavior

Tailwind default breakpoints (`sm` 640, `md` 768, `lg` 1024, `xl` 1280). Desktop is the reference layout; narrower viewports reflow rather than hide capability. No viewport from 375px to 1920px scrolls the page horizontally; wide data (raw grids, mapping tables, JSON) scrolls inside its own card.

| Area | `xl`+ (≥1280) | `lg` (1024–1279) | `md` (768–1023) | Below `md` (phones) |
| :--- | :--- | :--- | :--- | :--- |
| Shell stepper | Full step names | Active step named; others show number only (full name kept as tooltip and accessible name) | Same; wordmark hidden | Full-width second shell row; active step fills remaining width |
| `Next Step` | Label + icon, blocker inline | Label + icon, blocker as tooltip | Same | Arrow icon only (label kept `sr-only`) |
| Left context rail | Inline, 288px | Inline, 256px | Slide-over drawer | Slide-over drawer |
| Step 4 panes | Side by side (7 / 5 columns), each scrolls internally | Same | Stacked, each `min(70vh, 40rem)` tall; page scrolls | Same |

- **Rail drawer (`ResponsiveRail.tsx`):** below `lg`, a slim toggle bar above the workspace shows the rail name, item count and (Step 3) the active **Source Table**. Opening slides the rail in from the left over a 45% black scrim, moves focus to its first control and shows a close button beside it; scrim click, the close button or `Escape` closes it and returns focus to the toggle. The drawer is `visibility: hidden` while closed so it never takes tab focus; visibility flips instantly on open and is delayed until the 200ms slide-out ends on close. The open drawer's shadow is the one deliberate exception to the Flat Bench Rule: it is a temporary overlay, not a resting surface.
- **Content widths:** the Step 1 editor caps at `max-w-4xl`; the Step 2 workspace caps at `96rem` so raw grids use wide monitors. Main gutters are 16px below `md`, 24px from `md`.
- **Minimum-width content:** the Step 3 **Table Pipeline** table and **JSON-Tree** lines hold a `40rem` minimum and scroll horizontally inside their card rather than collapsing columns.
- **Wrapping bars:** the Map Fields header bar, Output Records pane header, Step 4 summary bar and JSON Compare toolbars wrap controls onto a new line instead of overflowing.

## Elevation & Depth

Flat by default. Depth comes from tonal layering (ground → surface → subtle surface) and 1px hairlines, not shadows. The only shadow in the system is `shadow-lg` on floating popovers (the cell-cleanup popover), where a layer genuinely sits above the grid.

### Named Rules
**The Flat Bench Rule.** Surfaces never lift at rest or on hover. A shadow means "this floats above the grid", and only popovers float.

## Shapes

Gently squared corners: 4px (`rounded`) on almost every control, pill and panel, 6px (`rounded-md`) on larger cards and table frames. Shapes are rectangular and ruled; dashed 1px borders mark drop zones and empty states.

## Components

### Top Shell (`HeaderShell.tsx`)
- **Structure:** the bespoke SVG grid-to-arrow mark, `Wrangler` wordmark, segmented **Tool Switcher** (`Excel → JSON` | `JSON Compare`, `aria-pressed`), the clickable 4-step stepper, the theme toggle, and the `Next Step` CTA. The stepper and Next Step are hidden while JSON Compare is active.
- **Step pills:** active = shell-pill-active fill; completed = shell-pill fill with a check; upcoming = transparent with shell-muted text.
- **Next Step:** a primary fill. When disabled it drops to 45% opacity and states its blocker (select a Target Schema, select a Source Table, confirm merged regions), inline at ≥1280px and via tooltip and `aria-describedby` below that. On phones the shell wraps to two rows (see Responsive Behavior).

### Buttons
- **Shape:** 4px radius, 28px high, 12px medium label, with an optional 12–14px Lucide icon.
- **Primary:** primary fill and border with primary-fg text; hover goes to primary-hover. One primary per toolbar.
- **Secondary:** subtle-surface fill with a strong hairline and ink text.
- **Disabled:** 40–50% opacity with a `not-allowed` cursor.

### Segmented Controls
- A subtle-surface tray with a hairline border and 2px padding. The active option gets a surface fill and ink text; inactive options are muted. Used for the tool switcher, Table Pipeline ↔ JSON-Tree, row filters, export mode, Pretty | Minified, and ASC | DESC. Always `role="group"` + `aria-pressed`.

### Inputs / Fields
- **Style:** ground-coloured well, 1px strong hairline, 4px radius, 28px high, mono for paths and values.
- **Focus:** a 2px focus-ring outline with 2px offset; the caret uses the primary colour.
- **Checkboxes:** native controls with `accent-color: var(--ms-primary)`; `color-scheme` follows the theme.

### Browser Surfaces
- Text selection uses the selection tokens (`--ms-selection-bg` / `--ms-selection-fg`); placeholders use muted ink; scrollbars use strong-hairline thumbs on a transparent track.
- Theme state persists in `localStorage` (`wrangler-theme`, guarded) and is applied to `<html data-theme>` before first paint, so dark-theme users never see a light flash.
- `frontend/public/favicon.svg` carries the shell mark.

### Status Pills & Badges
- Soft status fill + status text (+ status border for errors), 4px radius, 10–11px mono. Used for `REQ`, type badges, `ERR: missing (n rows)`, `New` / `Missing` drift columns, `V` / `H` merge anchors, and the Valid / Invalid / Ignored counters.

### Data Tables
- 11px uppercase tracked headers on the subtle surface, 32–36px rows, 1px hairline column and row rules, mono cells. Invalid rows take the danger-soft tint with a leading error icon; error cells keep hairline rules (the tint and icon carry the state). Pagination via `TablePaginationBar.tsx`.

### Step 3 Dual Mapper (signature)
- The auto-match **Mapping Profile** banner (`XX% header overlap`, one-click Apply, `New` / `Missing` pills, Save/Update/Import/Export) sits above a segmented toggle between the **Table Pipeline** (inline rule chain: Columns/Constant toggle, source column selects, `+ Col`, Trim, Case, date format, Default, plus a Row 1 sample preview) and the **JSON-Tree** (line-numbered indented JSON with the same inline controls and live coerced values, without row rules).

### Step 2 Merge Confirmation (signature)
- An amber banner and amber cell highlights for unconfirmed merged regions below the header row, distinguishing vertical from horizontal merges, with `Fill down` / `Keep blank` table controls and per-region Overrides. It turns green once everything is confirmed and blocks Next Step until then.

### Step 4 Validation, Export & Handoff
- Valid / Invalid / Ignored counters, row filter tabs, paginated Output Records and Ignored Rows tables, a syntax-highlighted JSON preview, the export-mode toggle, Copy to Clipboard, Download `.json`, and the grouped **Send to JSON Compare** split control (smart `→ A` / `→ B` target plus explicit Baseline (A) and Comparison (B)).

### JSON Compare Workspace
- A control and sort bar (Ignore key order, Swap A ↔ B, Array Path, Compare Key, ASC | DESC, Match records by key, Apply Sort to Editors). Dual Baseline (A) and Comparison (B) editors with upload and drag-and-drop (20 MB limit), a status pill, and Format / Minify / Sort Keys / Clear. A summary strip with the verdict pill and Same / Changed / Added / Removed counters. A 50-record paginated Record Diff Table ↔ Sorted Side-by-Side JSON, plus diff report and sorted-JSON exports.

## Do's and Don'ts

### Do:
- **Do** take every colour from an `--ms-*` token so both themes stay in lockstep.
- **Do** keep transitions to colour/opacity at 150ms (`transition-colors duration-150`).
- **Do** use semantic landmarks, `aria-current="step"`, `role="group"` + `aria-pressed` segments, explicit labels, and `role="alert"` / `role="status"` live regions.
- **Do** keep text at WCAG AA (≥ 4.5:1) in both themes and keep every control keyboard-reachable with a visible focus ring.
- **Do** explain why a primary action is disabled.

### Don't:
- **Don't** use bare `border` / `divide-*` expecting a colour from text; the base layer pins it to the hairline token, and anything else must be explicit.
- **Don't** add shadows to resting surfaces or animate layout for show.
- **Don't** use green, amber or red outside their status meanings.
- **Don't** set data in the UI sans or labels in monospace.

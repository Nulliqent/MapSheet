# Surface Brief: Wrangler Workspace

- **Scope**: Main 4-step web workbench (`/` — Target Schema → Upload & Tables → Map Fields → Preview & Export)
- **Visitor Mode**: Operate (code-led)
- **Audience & Job**: Internal ops analysts and developers normalizing recurring multi-sheet/multi-file `.xlsx` workbooks with varying column layouts into a validated JSON array matching a **Target Schema**.
- **Approved Comps**:
  - Primary (Light default & Pipeline layout): `.impeccable/mocks/decision/direction-a-cartographic.jpg`
  - Secondary (Dark theme & JSON-Tree view toggle): `.impeccable/mocks/decision/direction-c-darkbench.jpg`

## Direction contract

- **THESIS**: A precision tabular-to-JSON workbench combining **Cartographic Survey Sheet** daylight clarity (default) with **Dark-Room Data Bench** dark mode (toggle) and a Step 3 **Table / JSON-Tree** view toggle — refusing generic grey SaaS forms and opaque multi-modal mapping wizards.
- **OWN-WORLD**: Light default uses a committed deep slate-teal shell (`#0F292E`) over a cool-paper workspace (`#F7F9F8` ground, `#FFFFFF` panels, `#E2E8E6` 1px hairlines) with emerald-teal primary actions (`#0D7A6F`). Dark theme switches to obsidian-graphite (`#0D1117` ground, `#161B22` panels, `#262C36` borders) with sky-cyan primary (`#38BDF8`). Both share workhorse UI sans + `JetBrains Mono` (`tabular-nums`), compact `32–36px` row rhythm, and strict semantic states (green matched, amber new/missing columns, red coercion/required errors).
- **STORY**: Users immediately see where they are in the 4-step pipeline, pick or infer a **Target Schema**, inspect raw `.xlsx` sheets to lock header rows, verify auto-matched **Mapping Profiles** (≥60% overlap) with live per-field transform outputs, resolve or toggle invalid rows, and export a trusted JSON array.
- **FIRST VIEWPORT**: Edge-to-edge desktop workbench with a committed top header (`Wrangler` mark, 4-step horizontal stepper, theme toggle, primary step CTA), a compact left rail for **Source Tables** & **Source Columns** (flagging new/missing columns), and a full-height main workspace hosting the active step's editor/table and live preview.
- **FORM**: Operate 4-step workbench with dual-theme Cartographic Light / Dark-Room Graphite system and Step 3 Inline Transform Pipeline + JSON-Tree view toggle. `seed: none (unavailable)`
- **FINISH**: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Key States & Interactions

- **Step 1 (Target Schema)**: Visual nested field editor + "Generate from sample JSON" panel + JSON import/export; empty state prompts creating a first schema or pasting sample JSON.
- **Step 2 (Upload & Tables)**: Multi-file `.xlsx` dropzone, per-file worksheet checklist, interactive header-row selector on a paginated raw spreadsheet preview, **Merge Fill Rule** amber confirmation banner & region highlights (distinguishing vertical vs. horizontal merges below the header row, requiring explicit *Fill* vs. *Keep blank* confirmation before advancing, with table/column controls and per-region overrides; pre-selected for one-click confirmation when a saved **Mapping Profile** matches), **Row Ignore Rule** controls (per-row toggles, row-number/range input, click-cell garbage-value exclusion with inline dimmed/strikethrough rows toggle), and a dedicated **Ignored Rows** tab with reason badges and restore/unignore actions.
- **Step 3 (Map Fields)**: Auto-match **Mapping Profile** banner (`XX% header overlap`, amber `new`/`missing` column pills, red error count), **Table Pipeline** (default) ↔ **JSON-Tree** view toggle, inline source column multi-select + concat separator + trim/case/type/date/default controls, and live Row 1 sample preview per field.
- **Step 4 (Preview & Export)**: Paginated combined **Output Records** table + live syntax-highlighted JSON preview (`Pretty | Minified`), separate `Valid` / `Invalid` / `Ignored` counters, dedicated **Ignored Rows** tab with reason badges and restore/unignore controls, filterable validation error list, export mode toggle (`Skip invalid rows` vs. `Include with null fallback`; ignored rows always excluded), Download `.json`, and Copy to Clipboard.
- **Motion & A11y**: 150–200ms state transitions only, WCAG AA contrast in both themes, full keyboard navigation across forms, dropdowns, and tables.

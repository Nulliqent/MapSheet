# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + TypeScript + Vite + Tailwind CSS frontend paired with a Python (`FastAPI` + `pandas` + `openpyxl`) backend and SQLite persistence in a named Docker volume, packaged as a single Docker container (`docker compose up`).

## Users

Internal operations analysts and developers who regularly receive `.xlsx` workbooks from different vendors or clients — each with different column headers, sheet layouts, and header rows — and need to normalize them into a clean, consistent JSON array for downstream APIs, scripts, or databases.

## Product Purpose

Wrangler eliminates repetitive manual spreadsheet cleanup, one-off conversion scripts, and brittle ad-hoc JSON comparisons. Users define reusable **Target Schemas**, upload one or more `.xlsx` **Source Files**, select worksheets (**Source Tables**) and their header rows, map columns with lightweight transforms (concatenation, trimming, casing, date formatting, type coercion, defaults), export a validated JSON array of **Output Records**, and verify or compare JSON snapshots side-by-side in **JSON Compare** via key-sorted semantic diffing. Success means turning a messy multi-sheet workbook into trusted JSON in under a minute — doing it in seconds on repeat uploads via auto-matched **Mapping Profiles** — and immediately verifying changes across runs without leaving the workbench.

## Positioning

Unlike generic online Excel-to-JSON converters (which blindly dump flat sheet headers) or heavy ETL suites (which require pipelines, accounts, and cloud infrastructure), Wrangler is a zero-auth, single-container Docker workbench purpose-built for recurring schema-driven `.xlsx`-to-JSON normalization with header-overlap **Mapping Profile** auto-matching, multi-sheet/multi-file unioning, and built-in client-side **JSON Compare** for sorting and diffing exported or external JSON payloads.

## Operating Context

- Desktop and laptop browsers primarily (wide tabular previews, side-by-side field mapping, and live JSON output inspection).
- Self-hosted via Docker (`docker compose up`) for local or internal team use; no login or authentication in v1.
- Uploaded `.xlsx` files are ephemeral (24h TTL temp storage, never permanently archived); **Target Schemas** and **Mapping Profiles** persist in SQLite inside a named Docker volume with JSON import/export for portability.

## Capabilities and Constraints

- **Inputs**: `.xlsx` workbooks only, supporting multiple **Source Files** and multiple worksheets (**Source Tables**) per session, each with a configurable header row, **Merge Fill Rules**, **Row Ignore Rules**, and independent column mapping.
- **Source Table Cleanup (Merged Cells & Ignored Rows)**:
  - **Merge Fill Rules**: Automatically detect and highlight merged cell regions intersecting data rows (`row > header_row`), distinguishing vertical vs. horizontal merges. Default to unconfirmed (never silently fill); require explicit user confirmation (*Fill* with anchor value vs. *Keep blank*, or *Ignore row* for horizontal banners) at the **Source Table** or column level with per-region overrides before advancing past Step 2. Confirmed fills execute *before* **Row Ignore Rules**.
  - **Row Ignore Rules**: Exclude unwanted raw rows before **Field Mappings** and validation run — via manual per-row toggles or row-number/range input (e.g., `2, 5-8`), or by clicking any cell in a column to ignore all rows matching that garbage value (trimmed, case-insensitive exact match; supports multiple values per column, multiple columns OR-combined, and empty cells).
  - **Ignored Rows Preview**: Inline dimmed/strikethrough display (toggleable) in Step 2 plus a dedicated **Ignored Rows** tab in both Steps 2 and 4 showing raw row data, reason badges (`Manual`, `Column rule: <col> = "<val>"`, `Blank row`), and one-click restore or rule removal.
- **Outputs**: A single combined JSON array of **Output Records** (nested object paths supported), with download `.json`, copy to clipboard, pretty/minified toggle, live JSON preview, and one-click **Send to JSON Compare** handoff.
- **Shared Tool Switcher & Step 4 Handoff**:
  - Top-shell segmented **Tool Switcher** toggles between **Excel → JSON** and **JSON Compare** while preserving full in-memory session state across both tools (including selected **Target Schema**, **Source Files**, **Field Mappings**, and Step 4 preview/export settings).
  - Step 4 (*Preview & Export*) provides **"Send to JSON Compare"** to fetch the complete exported **Output Records** using the active export mode (`Include with null fallback` vs. `Skip invalid rows`), smart-defaulting to **Baseline JSON** (A) when empty or **Comparison JSON** (B) when Baseline already has data — with explicit **Baseline (A)** and **Comparison (B)** direct targets — then switches into **JSON Compare**.
- **JSON Compare (Client-Side)**:
  - Runs 100% client-side in browser memory (`ADR-0004`) with zero backend endpoints or Web Storage persistence; inputs support pasting, `.json` file upload, and drag-and-drop (up to 20 MB) with inline Format, Minify, Sort Keys, Clear, and Swap A ↔ B actions.
  - Auto-discovers wrapper **Array Paths** and nested dot-path **Compare Keys**; sorts both arrays using natural alphanumeric/numeric/boolean ordering (`ASC` / `DESC`, nulls/missing grouped at bottom), pairs matching records by **Compare Key** (or positional index when toggled off) with deterministic duplicate-key occurrence pairing and duplicate/missing-key warnings, and supports **Apply Sort to Editors** and **Ignore key order**.
  - Surfaces a live verdict (`Data is identical` vs. diff record counts), `Same` / `Changed` / `Added` / `Removed` counters, `All | Changes Only | Identical` filters, a 50-record paginated **Record Diff Table**, a syntax-highlighted **Sorted Side-by-Side JSON** view (with DOM preview truncation protection), and **Diff Report JSON** / **Sorted Baseline & Comparison JSON** exports.
- **Target Schemas**: Visual field builder (nested path, type, required, default), "Generate from sample JSON", and JSON import/export.
- **Field Mappings**: 1-to-1 or multi-column concatenation with custom separator, whitespace trim (on by default, toggleable), `UPPERCASE`/`lowercase` casing, type coercion (string, number, boolean, date), ISO-8601 (`YYYY-MM-DD`) or custom date format, and constant/default values.
- **Mapping Profiles**: Saved in SQLite + JSON export/import; auto-suggested when header overlap is ≥ 60%, flagging missing or newly added source columns. Persist column garbage-value **Row Ignore Rules** (auto-applied with a live ignored-row count badge on match) and **Merge Fill Rules** (pre-selected for one-click confirmation on match); manual row-number ignores remain session-only.
- **Validation**: Auto-skip blank rows and exclude ignored rows in all export modes; surface inline row/field errors in preview with separate `Valid`, `Invalid`, and `Ignored` counters; user chooses on export between skipping invalid rows or exporting with `null`/fallback values.
- **Scale**: Targets up to ~50,000 rows / ~20 MB per session with paginated/virtualized previews.
- **Terminology**: Canonical terms are defined in [GLOSSARY.md](./GLOSSARY.md); architectural boundaries in [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md).

## Product Principles

1. **Zero silent data corruption**: Surface every coercion failure, missing required field, and unmapped column explicitly before export; never silently drop or mangle data without user control.
2. **Repeat work gets faster**: Auto-match **Mapping Profiles** by header overlap and keep schemas/profiles reusable so recurring vendor files take seconds instead of minutes.
3. **One abstraction from upload to export**: Multi-sheet workbooks and multi-file uploads both normalize to **Source Tables**, keeping the mental model and UI uniform.
4. **Precision over ornament**: Users are inspecting raw rows, column types, and JSON payloads; scanability, alignment, and clear state feedback matter more than decorative chrome.

## Accessibility & Inclusion

Greenfield identity targeting WCAG AA contrast ratios and full keyboard navigability across forms, mapping selectors, and data tables.

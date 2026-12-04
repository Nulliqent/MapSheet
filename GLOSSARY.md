# Wrangler

Wrangler maps tabular `.xlsx` spreadsheets with varying column layouts into a normalized JSON array matching a **Target Schema**.

## Language

**Source File**:
An uploaded `.xlsx` workbook containing one or more **Source Tables**.
_Avoid_: Upload, document, input file

**Source Table**:
A single worksheet extracted from a **Source File**, starting at a configured header row.
_Avoid_: Sheet, dataset, tab, grid

**Target Schema**:
A named definition of the desired JSON object structure for each **Output Record**, specifying nested field paths, expected types, and whether fields are required.
_Avoid_: Output format, template, destination schema

**Field Mapping**:
A rule that populates one field in a **Target Schema** from one or more **Source Table** columns, optionally applying transforms (concatenation, whitespace trimming, casing, type coercion) or a default/constant value.
_Avoid_: Column link, rule, binding

**Mapping Profile**:
A saved, reusable collection of **Field Mappings** — plus optional column garbage-value **Row Ignore Rules** and **Merge Fill Rules** — that maps a **Source Table** header layout to a **Target Schema**, auto-suggested when a future input has matching headers.
_Avoid_: Template, preset, config

**Row Ignore Rule**:
A rule attached to a **Source Table** that excludes raw rows before **Field Mappings** and validation run — either by manual row numbers/ranges (session-only) or by matching a selected garbage value (including empty) in a specific column (trimmed, case-insensitive exact match).
_Avoid_: Skip filter, row blocklist, exclude rule

**Merge Fill Rule**:
A user-confirmed policy resolving merged cell regions intersecting data rows (`row > header_row`) as either *Fill* (propagate the top-left anchor value) or *Keep blank*, configurable per **Source Table** or column with per-region overrides.
_Avoid_: Unmerge setting, merge propagation, fill-down toggle

**Output Record**:
A single JSON object produced by applying a **Mapping Profile** to one non-ignored row of a **Source Table**; the final export is a JSON array of **Output Records** combined across all selected **Source Tables**.
_Avoid_: Row, item, result object

**Output Scope**:
The Step 4 selector that limits which selected **Source Tables** feed the preview, validation, ignored-row audit, **Output Records**, copy, download, and Send to **JSON Compare**: all selected (combined), one **Source File**, or one **Source Table** of a multi-sheet **Source File**. Session-only; falls back to all selected when its target is removed.
_Avoid_: Filter, export target, view mode

**JSON Compare**:
The client-side comparison tool inside Wrangler that sorts and diffs two JSON payloads (**Baseline JSON** and **Comparison JSON**), accessible alongside the Excel-to-JSON workflow via the shared top-shell tool switcher.
_Avoid_: JSON Studio, Diff Viewer, JSON Tool

**Baseline JSON**:
The left-hand (A) JSON input in **JSON Compare** representing the reference or prior snapshot against which differences are evaluated.
_Avoid_: Left JSON, Original, Old file

**Comparison JSON**:
The right-hand (B) JSON input in **JSON Compare** representing the candidate or updated snapshot compared against the **Baseline JSON**.
_Avoid_: Right JSON, Target JSON, New file

**Compare Key**:
The user-selected dot-path field (e.g., `order.id`) used in **JSON Compare** to sort both JSON arrays and align matching records across **Baseline JSON** and **Comparison JSON**.
_Avoid_: Sort column, Join field, Primary key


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

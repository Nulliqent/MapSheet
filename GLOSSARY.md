# MapSheet

MapSheet maps tabular `.xlsx` spreadsheets with varying column layouts into a normalized JSON array matching a **Target Schema**.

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
A saved, reusable collection of **Field Mappings** that maps a **Source Table** header layout to a **Target Schema**, auto-suggested when a future input has matching headers.
_Avoid_: Template, preset, config

**Output Record**:
A single JSON object produced by applying a **Mapping Profile** to one row of a **Source Table**; the final export is a JSON array of **Output Records** combined across all selected **Source Tables**.
_Avoid_: Row, item, result object

# Client-Side Browser Execution for JSON Compare

Wrangler executes **JSON Compare** (parsing, field-path discovery, array sorting by **Compare Key**, key-aligned record matching, and semantic diffing) entirely client-side in TypeScript inside the browser, rather than adding Python FastAPI endpoints on the backend. Unlike `.xlsx` workbooks — which [ADR-0002](./0002-python-backend-excel-processing.md) delegates to Python (`openpyxl` + `pandas`) to handle binary workbook formats, serial dates, merged cells, and cached formulas — JSON is natively parsed by the browser (`JSON.parse`), so client-side execution delivers zero-latency feedback on every keystroke, sort-field change, and filter toggle without ephemeral file uploads or server round-trips.

## Considered Options

- **Python FastAPI backend endpoints (dropped)**: Routing JSON comparison through FastAPI would align with ADR-0002's server-side model and could handle > 50 MB files, but adds network latency on every live edit or sort toggle and requires ephemeral upload storage/TTL management for inputs that are already text in the browser.
- **Client-side TypeScript in browser (chosen)**: Keeps editing, sorting both arrays by **Compare Key**, and semantic diffing instantaneous for the target ~10–20 MB JSON payloads, with zero backend storage or API surface area; pure comparison logic lives in `frontend/src/utils/` so it remains independently unit-testable and can be moved into a Web Worker later if larger payloads are needed.

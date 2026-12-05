# Wrangler Architecture

Living architecture reference for **Wrangler**. Uses canonical terms from [GLOSSARY.md](../GLOSSARY.md) and reflects decisions in [docs/adr/](./adr/).

## System Topology

Single Docker container in production: FastAPI serves both `/api/*` and the built Vite static bundle on one port, published only on host loopback (`127.0.0.1:8000`) by default. An in-process Egress Guard ([ADR-0005](./adr/0005-in-process-egress-guard.md)) blocks all outbound connections except container loopback and explicitly allowlisted hosts. In local dev, Vite proxies `/api/*` to FastAPI.

```mermaid
flowchart LR
    Browser["Browser on host machine (React + Vite + Tailwind)<br/>Excel → JSON | JSON Compare (ADR-0004)"]
    Internet(["Internet / LAN / host services"])

    subgraph Container["Docker Container (FastAPI :8000, published on 127.0.0.1)"]
        Static["Static Frontend Bundle + bundled fonts (CSP 'self')"]
        Guard["Egress Guard (loopback + allowlist only, ADR-0005)"]
        API["FastAPI Router (/api/*)"]
        Excel["Excel Engine (openpyxl + pandas)"]
        Mapper["Mapping & Validation Engine"]
        Matcher["Profile Auto-Matcher"]
        Repo["SQLite Repository"]
        TempStore["Ephemeral Upload Store (24h TTL)"]
    end

    Volume[("Named Docker Volume (/data/wrangler.db)")]
    TmpDir[("Container Temp Dir (/tmp/wrangler)")]

    Browser -- "GET /" --> Static
    Browser -- "REST JSON / multipart" --> API
    API --> Excel
    API --> Mapper
    API --> Matcher
    API --> Repo
    API --> TempStore
    Excel --> TempStore
    Mapper --> Excel
    Matcher --> Repo
    Repo --> Volume
    TempStore --> TmpDir
    Guard -. "blocked unless WRANGLER_EGRESS_ALLOWLIST" .-x Internet
```

## Mapping & Export Pipeline

Both multi-sheet workbooks and multi-file uploads normalize into a list of **Source Tables** before mapping, so every downstream stage operates on the same abstraction.

```mermaid
flowchart TD
    Upload["Upload 1..N .xlsx Source Files"] --> Store["Save to Ephemeral Temp Store (upload_id)"]
    Store --> Inspect["Inspect Sheets, Raw Rows & Merged Regions (choose header row)"]
    Inspect --> Merge["Apply Confirmed Merge Fill Rules (row > header_row)"]
    Merge --> Ignore["Apply Row Ignore Rules (blank, manual rows/ranges, column garbage values)"]
    Ignore --> Tables["Filtered Source Tables (headers + active & ignored rows)"]
    Tables --> Match["Auto-Match Saved Mapping Profiles (>= 60% header overlap)"]
    Match --> Map["Apply Field Mappings per Source Table"]
    Map --> Transform["Transforms: concat, trim, case, date format, type cast, defaults"]
    Transform --> Validate["Validate Against Target Schema (flag errors)"]
    Validate --> Union["Combine Output Records Across All Source Tables"]
    Union --> Export["Preview & Export JSON Array (skip invalid or null fallback; ignored always excluded)"]
```

## Module Boundaries

| Layer | Responsibility | Owns | Does Not Own |
| :--- | :--- | :--- | :--- |
| **Frontend** (`frontend/`) | Shared top-shell Tool Switcher hosting the 4-step **Excel → JSON** UI (`Target Schema → Upload & Tables → Map Fields → Preview & Export`), Step 4 → **JSON Compare** handoff, and client-side **JSON Compare** ([ADR-0004](./adr/0004-client-side-json-compare.md)) | In-memory UI state across both tools, schema/mapping editors, JSON preview, Step 4 handoff, client-side JSON parsing/sorting/diffing/exports, download/copy | `.xlsx` parsing, transform execution, backend schema/profile persistence |
| **API** (`backend/app/api/`) | HTTP endpoints, request/response schemas, static asset serving (`backend/app/main.py`) | Routing, input validation, error formatting | Excel parsing logic, SQL queries, JSON Compare execution |
| **Excel Engine** (`backend/app/excel/`) | Read `.xlsx` workbooks, list sheets, extract raw rows, merged-cell metadata & header-aligned tables | `openpyxl`/`pandas` integration, merged-region detection, **Merge Fill Rules**, **Row Ignore Rules** & blank-row filtering | Target schema validation, storage |
| **Mapping Engine** (`backend/app/mapping/`) | Execute **Field Mappings**, run transforms, validate rows, score **Mapping Profiles** | Concat, trim, upper/lowercase, type/date coercion, defaults, overlap scoring | HTTP transport, file I/O |
| **Security** (`backend/app/security/`) | Runtime network & browser hardening ([ADR-0005](./adr/0005-in-process-egress-guard.md)) | Egress Guard socket hooks, egress policy parsing from env, fixed Content-Security-Policy middleware | Business logic, inbound port binding (owned by `docker-compose.yml`) |
| **Storage** (`backend/app/storage/`) | Persist **Target Schemas** & **Mapping Profiles**; manage ephemeral **Source Files** | SQLite schema/auto-init, JSON import/export serialization, 24h TTL cleanup | Business transforms |

### Frontend Tool Boundaries & Step 4 Handoff

- **Shared Top Shell & Lifted Session State (`App.tsx`, `HeaderShell.tsx`)**: A segmented Tool Switcher (`Excel → JSON` | `JSON Compare`) toggles the active workspace. Switching tools hides/shows the 4-step Excel stepper and `Next Step` CTA while preserving all Step 1–4 Excel state (selected **Target Schema**, **Source Files**, **Field Mappings**, and lifted Step 4 preview/export settings) alongside **JSON Compare** inputs and options in browser memory.
- **Step 4 → JSON Compare Handoff (`PreviewExportStep.tsx`, `PreviewSummaryBar.tsx`, `Step4SendToCompareControl.tsx`, `OutputScopeSelect.tsx`, `utils/outputScope.ts`, `useOutputScope.ts`, `usePreviewExportState.ts`)**: An **Output Scope** selector (default all selected; or one **Source File**; or one **Source Table** of multi-sheet files) filters `selectedTables` before transform inputs are built, so preview, counters, ignored rows, JSON preview, copy, download, and handoff all follow it, and exported filenames derive from the scoped **Source File**/sheet. Clicking **Send to JSON Compare** fetches the complete exported **Output Records** via `POST /api/transform/export` using the active export mode (`fallback` vs. `skip_invalid`), smart-defaults into **Baseline JSON** (A) when empty or **Comparison JSON** (B) when A already holds content (with explicit **Baseline (A)** and **Comparison (B)** overrides), and activates **JSON Compare**.
- **Client-Side JSON Compare Engine (`utils/jsonCompare*.ts`, `hooks/useJsonCompare*.ts`, `JsonCompareStep.tsx`)**: Pure TypeScript modules handle parsing, 20 MB `.json` upload validation (`FileReader`), wrapper **Array Path** and leaf **Compare Key** discovery, natural numeric-aware sorting, deterministic occurrence-paired duplicate/missing-key alignment, prototype-pollution (`__proto__`, `constructor`, `prototype`) and 64-level depth guards, paginated **Record Diff Table** (50/page) / **Sorted Side-by-Side JSON** views, and **Diff Report JSON** / **Sorted JSON** exports with zero server round-trips.

## Core API Contracts

- `GET /api/health` — Liveness probe returning `{"status": "ok"}`.
- `POST /api/uploads` — Upload `.xlsx` **Source File**; returns `upload_id` and sheet list.
- `DELETE /api/uploads/{upload_id}` — Remove uploaded file from ephemeral storage.
- `GET /api/uploads/{upload_id}/sheets/{sheet}/preview?header_row=N&page=P&page_size=S` — Return paginated raw rows, extracted headers, and merged-cell regions intersecting data rows (`row > header_row`) for header-row selection, **Merge Fill Rule** confirmation, and **Row Ignore Rule** configuration.
- `GET/POST/PUT/DELETE /api/schemas` — CRUD for **Target Schemas** (plus `POST /api/schemas/infer` from sample JSON).
- `GET/POST/PUT/DELETE /api/profiles` — CRUD for **Mapping Profiles** (persisting **Field Mappings**, column garbage-value **Row Ignore Rules**, and **Merge Fill Rules**; plus `POST /api/profiles/match` by source headers).
- `POST /api/transform/preview` — Apply **Merge Fill Rules**, **Row Ignore Rules**, mapping, and validation across selected **Source Tables**; return paginated **Output Records**, ignored rows (with ignore reasons), separate `valid`/`invalid`/`ignored` counts, and row/field error summary.
- `POST /api/transform/export` — Return full combined JSON array (`skip_invalid` vs. `fallback` mode, pretty vs. minified; ignored rows always excluded and reported via `X-Ignored-Rows`).

## Architectural Invariants

1. **`.xlsx` only**: Input ingestion accepts `.xlsx` workbooks only; output is always a single JSON array of **Output Records**.
2. **Unified Source Table abstraction**: Multi-sheet and multi-file inputs both flatten into independent **Source Tables** that map and union into one output array (no cross-sheet joins).
3. **Ephemeral uploads**: Uploaded `.xlsx` files live in temp storage with 24h TTL cleanup and explicit delete-on-remove; they are never stored in SQLite or Git.
4. **Git-clean persistence**: SQLite lives in a named Docker volume (`/data/wrangler.db`), auto-initialized on startup; `*.db` is excluded from Git.
5. **No auth, single container**: Production runs as one container on one port with no login or external database service.
6. **Client-side ephemeral JSON Compare**: **JSON Compare** executes 100% in browser memory ([ADR-0004](./adr/0004-client-side-json-compare.md)); **Baseline JSON** and **Comparison JSON** payloads and diff results are never sent to backend endpoints or persisted in SQLite, `localStorage`, or `sessionStorage`.
7. **No internet egress by default** ([ADR-0005](./adr/0005-in-process-egress-guard.md)): The running backend may only open connections to container loopback unless `WRANGLER_EGRESS_GUARD=off` or the destination is listed in `WRANGLER_EGRESS_ALLOWLIST`; the container port is published on `127.0.0.1` unless `WRANGLER_BIND_ADDR` says otherwise; the served page loads no external resources (bundled fonts, fixed `'self'` CSP).

## Runtime Configuration

| Variable | Container default | Purpose |
| :--- | :--- | :--- |
| `WRANGLER_DB_PATH` | `/data/wrangler.db` | SQLite file inside the named volume |
| `WRANGLER_UPLOAD_DIR` | `/tmp/wrangler` | Ephemeral **Source File** store |
| `WRANGLER_STATIC_DIR` | `/app/static` | Built frontend bundle |
| `WRANGLER_EGRESS_GUARD` | `on` | Only the exact value `off` disables the Egress Guard; anything else keeps it on (fail closed) |
| `WRANGLER_EGRESS_ALLOWLIST` | _(empty)_ | Comma-separated exact hostnames/IPs the backend may reach (any port, no wildcards) |
| `WRANGLER_BIND_ADDR` | `127.0.0.1` | Host interface the compose port is published on (`docker-compose.yml` only) |

## Maintaining This Document

Update this file in the same change whenever you:
- Add, remove, or split a top-level module in `frontend/` or `backend/`
- Add, rename, or remove an API endpoint or change the mapping pipeline stages
- Change storage, file lifecycle, Docker container topology, or network exposure/egress rules

Skip updates for internal refactors, UI styling tweaks, or adding new unit tests that leave boundaries unchanged. When reversing an architectural decision, supersede its ADR in [docs/adr/](./adr/) as well.

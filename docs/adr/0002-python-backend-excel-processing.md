# Python Backend (FastAPI + pandas/openpyxl) for Excel Processing

Wrangler uses a React + TypeScript + Vite + Tailwind frontend paired with a Python (`FastAPI` + `pandas` + `openpyxl`) backend for `.xlsx` parsing, transformation, validation, and JSON generation. Because Wrangler is already deployed via Docker, delegating spreadsheet parsing to `pandas`/`openpyxl` avoids browser-side Excel edge cases (serial dates, cached formula values, messy types, and larger workbooks) and makes future transforms straightforward.

## Considered Options

- **Client-side browser processing with SheetJS (dropped)**: We initially considered parsing `.xlsx` entirely in the browser with no backend server, and dropped it because `pandas` + `openpyxl` provides more reliable Excel handling and a cleaner foundation for server-side transformations, while Docker already gives us a one-command runtime.

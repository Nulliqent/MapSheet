# SQLite in a Named Docker Volume for Schemas and Mapping Profiles

**Target Schemas** and **Mapping Profiles** are persisted in a SQLite database stored inside a named Docker volume (auto-initialized on container startup, with `*.db` excluded from Git) rather than a host bind-mount inside the repo or an external database container. This keeps `docker compose up` zero-config and self-contained while ensuring database files are never accidentally committed to Git.

## Considered Options

- **Browser `localStorage`**: Keeps the backend stateless, but profiles are lost on browser reset and cannot be shared across browsers hitting the same container.
- **Separate Postgres container**: Adds operational overhead and extra container orchestration without benefit for a single-team, low-concurrency tool.

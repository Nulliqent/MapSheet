from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.app.api.profiles import router as profiles_router
from backend.app.api.schemas import router as schemas_router
from backend.app.api.transform import router as transform_router
from backend.app.api.uploads import router as uploads_router
from backend.app.storage.db import SchemaRepository
from backend.app.storage.profiles import ProfileRepository
from backend.app.storage.uploads import UploadStore


def create_app(
    db_path: str | None = None,
    static_dir: str | None = None,
    upload_dir: str | None = None,
    upload_ttl_seconds: int = 86400,
) -> FastAPI:
    resolved_db = db_path or os.getenv("WRANGLER_DB_PATH", "/tmp/wrangler-dev.db")
    resolved_static = static_dir if static_dir is not None else os.getenv("WRANGLER_STATIC_DIR", "")
    resolved_upload_dir = upload_dir or os.getenv("WRANGLER_UPLOAD_DIR", "/tmp/wrangler")

    application = FastAPI(title="Wrangler API", version="0.1.0")
    application.state.schema_repo = SchemaRepository(resolved_db)
    application.state.profile_repo = ProfileRepository(resolved_db)
    application.state.upload_store = UploadStore(resolved_upload_dir, ttl_seconds=upload_ttl_seconds)

    @application.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    application.include_router(schemas_router)
    application.include_router(profiles_router)
    application.include_router(uploads_router)
    application.include_router(transform_router)

    if resolved_static:
        static_path = Path(resolved_static)
        static_root = static_path.resolve()
        if static_path.is_dir():
            assets_dir = static_path / "assets"
            if assets_dir.is_dir():
                application.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

            index_file = static_path / "index.html"

            @application.get("/{full_path:path}")
            def serve_spa(full_path: str) -> FileResponse:
                if full_path == "api" or full_path.startswith("api/"):
                    raise HTTPException(status_code=404, detail="API route not found.")
                candidate = (static_root / full_path).resolve()
                if (
                    full_path
                    and candidate != static_root
                    and candidate.is_relative_to(static_root)
                    and candidate.is_file()
                ):
                    return FileResponse(str(candidate))
                return FileResponse(str(index_file))

    return application


app = create_app()

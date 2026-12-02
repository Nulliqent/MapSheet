from __future__ import annotations

import time
import uuid
from pathlib import Path


class UploadStore:
    """Ephemeral filesystem store for uploaded .xlsx Source Files with TTL cleanup."""

    def __init__(self, upload_dir: str | Path, ttl_seconds: int = 86400) -> None:
        self.upload_dir = Path(upload_dir)
        self.ttl_seconds = ttl_seconds
        self.upload_dir.mkdir(parents=True, exist_ok=True)

    def _safe_path(self, upload_id: str) -> Path | None:
        try:
            parsed = uuid.UUID(upload_id)
        except ValueError:
            return None
        return self.upload_dir / f"{parsed}.xlsx"

    def purge_expired(self, now: float | None = None) -> int:
        cutoff = (now if now is not None else time.time()) - self.ttl_seconds
        removed = 0
        if not self.upload_dir.exists():
            return 0
        for entry in self.upload_dir.iterdir():
            if not entry.is_file():
                continue
            try:
                if entry.stat().st_mtime < cutoff:
                    entry.unlink()
                    removed += 1
            except FileNotFoundError:
                continue
        return removed

    def save(self, content: bytes) -> tuple[str, Path]:
        self.purge_expired()
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        upload_id = str(uuid.uuid4())
        target = self.upload_dir / f"{upload_id}.xlsx"
        target.write_bytes(content)
        return upload_id, target

    def get_path(self, upload_id: str) -> Path | None:
        self.purge_expired()
        target = self._safe_path(upload_id)
        if target is None or not target.is_file():
            return None
        return target

    def delete(self, upload_id: str) -> bool:
        self.purge_expired()
        target = self._safe_path(upload_id)
        if target is None or not target.is_file():
            return False
        target.unlink()
        return True

from __future__ import annotations

import io
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.excel import reader
from backend.app.main import create_app
from backend.app.mapping.infer import (
    MAX_FIELD_PATH_DEPTH,
    MAX_INFERRED_FIELDS,
    infer_fields_from_sample,
)


def make_client(tmp_path: Path, static_dir: Path | None = None) -> TestClient:
    app = create_app(
        db_path=str(tmp_path / "wrangler.db"),
        upload_dir=str(tmp_path / "uploads"),
        static_dir=str(static_dir) if static_dir else None,
    )
    return TestClient(app)


def _nested(depth: int) -> dict:
    node: dict = {"leaf": 1}
    for _ in range(depth):
        node = {"k": node}
    return node


def test_infer_rejects_excess_depth(tmp_path: Path) -> None:
    with pytest.raises(ValueError):
        infer_fields_from_sample(_nested(MAX_FIELD_PATH_DEPTH))
    res = make_client(tmp_path).post("/api/schemas/infer", json={"sample": _nested(MAX_FIELD_PATH_DEPTH + 5)})
    assert res.status_code == 422


def test_infer_rejects_too_many_fields() -> None:
    sample = {f"f{i}": 1 for i in range(MAX_INFERRED_FIELDS + 1)}
    with pytest.raises(ValueError):
        infer_fields_from_sample(sample)


def test_schema_field_path_length_and_depth_rejected(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    for path in ("a" * 513, ".".join(["a"] * (MAX_FIELD_PATH_DEPTH + 1))):
        res = client.post("/api/schemas", json={"name": "S", "fields": [{"path": path}]})
        assert res.status_code == 422


def test_upload_over_limit_returns_413(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from backend.app.api import uploads

    monkeypatch.setattr(uploads, "MAX_XLSX_UPLOAD_BYTES", 10)
    res = make_client(tmp_path).post("/api/uploads", files={"file": ("a.xlsx", b"x" * 50)})
    assert res.status_code == 413


def test_zip_bomb_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("x.bin", b"0" * 2048)
    monkeypatch.setattr(reader, "MAX_XLSX_UNCOMPRESSED_BYTES", 1024)
    with pytest.raises(reader.InvalidWorkbookError):
        reader.inspect_workbook_bytes(buf.getvalue())


def test_spa_does_not_serve_sibling_prefix_directory(tmp_path: Path) -> None:
    static_dir = tmp_path / "static"
    static_dir.mkdir()
    (static_dir / "index.html").write_text("INDEX", encoding="utf-8")
    sibling = tmp_path / "static-secret"
    sibling.mkdir()
    (sibling / "secret.txt").write_text("SECRET", encoding="utf-8")
    client = make_client(tmp_path, static_dir)
    res = client.get("/%2e%2e/static-secret/secret.txt")
    assert "SECRET" not in res.text
    assert client.get("/").text == "INDEX"

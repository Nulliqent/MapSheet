from __future__ import annotations

import io
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.excel import reader
from backend.app.main import MAX_REQUEST_BODY_BYTES, _resolve_static_file, create_app


def make_client(
    tmp_path: Path,
    static_dir: Path | None = None,
    raise_server_exceptions: bool = True,
) -> TestClient:
    app = create_app(
        db_path=str(tmp_path / "wrangler.db"),
        upload_dir=str(tmp_path / "uploads"),
        static_dir=str(static_dir) if static_dir else None,
    )
    return TestClient(app, raise_server_exceptions=raise_server_exceptions)


def test_spa_nul_byte_and_oserror_fallback_to_index(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    static_dir = tmp_path / "static"
    static_dir.mkdir()
    (static_dir / "index.html").write_text("INDEX_FALLBACK", encoding="utf-8")
    client = make_client(tmp_path, static_dir=static_dir)

    for bad_path in ("/%00", "/nested/%00file.js"):
        res = client.get(bad_path)
        assert res.status_code == 200
        assert res.text == "INDEX_FALLBACK"

    static_root = static_dir.resolve()
    assert _resolve_static_file(static_root, "bad\x00path") is None

    def raise_oserror(*_args: object, **_kwargs: object) -> Path:
        raise OSError("bad path")

    monkeypatch.setattr(Path, "resolve", raise_oserror)
    assert _resolve_static_file(static_root, "app.js") is None


def test_zip_entry_count_limit_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(reader, "MAX_XLSX_ZIP_ENTRIES", 5)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for idx in range(6):
            zf.writestr(f"entry_{idx}.xml", b"<x/>")
    with pytest.raises(reader.InvalidWorkbookError, match="archive entries"):
        reader.inspect_workbook_bytes(buf.getvalue())


def test_app_level_recursion_error_handler_returns_422(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from backend.app.api import schemas as schemas_api

    def raise_recursion(_sample: object) -> list[dict[str, object]]:
        raise RecursionError("maximum recursion depth exceeded")

    monkeypatch.setattr(schemas_api, "infer_fields_from_sample", raise_recursion)
    client = make_client(tmp_path, raise_server_exceptions=False)
    res = client.post("/api/schemas/infer", json={"sample": {"a": 1}})
    assert res.status_code == 422
    assert "deeply nested" in res.json()["detail"].lower()


def test_request_size_cap_returns_413_for_uploads_and_infer(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    oversized_header = {"Content-Length": str(MAX_REQUEST_BODY_BYTES + 1)}

    infer_res = client.post(
        "/api/schemas/infer",
        content=b'{"sample":{"a":1}}',
        headers={"Content-Type": "application/json", **oversized_header},
    )
    assert infer_res.status_code == 413

    upload_res = client.post(
        "/api/uploads",
        content=b"small",
        headers={"Content-Type": "multipart/form-data; boundary=x", **oversized_header},
    )
    assert upload_res.status_code == 413


def test_request_size_cap_rejects_streamed_oversized_infer_body(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import backend.app.main as main_mod

    monkeypatch.setattr(main_mod, "MAX_REQUEST_BODY_BYTES", 64)
    client = make_client(tmp_path)
    res = client.post(
        "/api/schemas/infer",
        json={"sample": {"long_key": "x" * 200}},
    )
    assert res.status_code == 413


def test_request_size_cap_enforced_across_all_api_write_methods(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import backend.app.main as main_mod

    client = make_client(tmp_path)
    oversized_header = {
        "Content-Type": "application/json",
        "Content-Length": str(MAX_REQUEST_BODY_BYTES + 1),
    }

    for method, path in (
        ("POST", "/api/transform/preview"),
        ("POST", "/api/schemas"),
        ("PUT", "/api/schemas/schema-1"),
        ("PATCH", "/api/profiles/profile-1"),
    ):
        res = client.request(method, path, content=b"{}", headers=oversized_header)
        assert res.status_code == 413

    monkeypatch.setattr(main_mod, "MAX_REQUEST_BODY_BYTES", 64)
    streamed_client = make_client(tmp_path)
    for method, path in (
        ("POST", "/api/transform/preview"),
        ("POST", "/api/schemas"),
        ("PUT", "/api/schemas/schema-1"),
        ("PATCH", "/api/schemas/schema-1"),
    ):
        res = streamed_client.request(
            method,
            path,
            json={"name": "oversized", "padding": "x" * 200},
        )
        assert res.status_code == 413

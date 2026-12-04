from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.main import create_app


def make_client(tmp_path: Path) -> TestClient:
    db_path = tmp_path / "wrangler.db"
    app = create_app(db_path=str(db_path))
    return TestClient(app)


def test_target_schema_crud_and_persistence(tmp_path: Path) -> None:
    db_path = tmp_path / "wrangler.db"
    client = TestClient(create_app(db_path=str(db_path)))

    # Starts empty on freshly auto-initialized SQLite DB
    res = client.get("/api/schemas")
    assert res.status_code == 200
    assert res.json() == []

    # Create a Target Schema with nested dot-paths
    payload = {
        "name": "Product Catalog v1",
        "fields": [
            {"path": "product.sku", "type": "string", "required": True, "default": None},
            {"path": "product.price", "type": "number", "required": True, "default": 0},
            {"path": "product.active", "type": "boolean", "required": False, "default": True},
            {"path": "product.effectiveDate", "type": "date", "required": False, "default": None},
        ],
    }
    create_res = client.post("/api/schemas", json=payload)
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["id"]
    assert created["name"] == "Product Catalog v1"
    assert len(created["fields"]) == 4
    assert created["fields"][0]["path"] == "product.sku"

    schema_id = created["id"]

    # Persists across a fresh app instance pointing at the same SQLite DB
    fresh_client = TestClient(create_app(db_path=str(db_path)))
    list_res = fresh_client.get("/api/schemas")
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1
    assert list_res.json()[0]["id"] == schema_id

    get_res = fresh_client.get(f"/api/schemas/{schema_id}")
    assert get_res.status_code == 200
    assert get_res.json()["name"] == "Product Catalog v1"

    # Update Target Schema
    update_payload = {
        "name": "Product Catalog v2",
        "fields": [
            {"path": "product.sku", "type": "string", "required": True, "default": None},
            {"path": "product.currency", "type": "string", "required": False, "default": "USD"},
        ],
    }
    update_res = fresh_client.put(f"/api/schemas/{schema_id}", json=update_payload)
    assert update_res.status_code == 200
    assert update_res.json()["name"] == "Product Catalog v2"
    assert [f["path"] for f in update_res.json()["fields"]] == ["product.sku", "product.currency"]

    # Delete Target Schema
    del_res = fresh_client.delete(f"/api/schemas/{schema_id}")
    assert del_res.status_code == 204
    assert fresh_client.get(f"/api/schemas/{schema_id}").status_code == 404


def test_infer_target_schema_from_sample_json(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    sample = {
        "product": {
            "sku": "PRD-4092-BLK",
            "price": 42.5,
            "inStock": True,
            "effectiveDate": "2026-11-15",
        },
        "notes": None,
    }
    res = client.post("/api/schemas/infer", json={"sample": sample})
    assert res.status_code == 200
    fields = {f["path"]: f for f in res.json()["fields"]}
    assert fields["product.sku"]["type"] == "string"
    assert fields["product.price"]["type"] == "number"
    assert fields["product.inStock"]["type"] == "boolean"
    assert fields["product.effectiveDate"]["type"] == "date"
    assert fields["notes"]["type"] == "string"
    assert fields["notes"]["required"] is False

    # Also accepts a JSON array of objects (infers from first object)
    arr_res = client.post("/api/schemas/infer", json={"sample": [{"id": 1, "name": "Alpha"}]})
    assert arr_res.status_code == 200
    arr_fields = {f["path"]: f["type"] for f in arr_res.json()["fields"]}
    assert arr_fields == {"id": "number", "name": "string"}

    # Rejects empty array or primitive sample
    bad_res = client.post("/api/schemas/infer", json={"sample": []})
    assert bad_res.status_code == 422


def test_health_endpoint(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_spa_static_serving_and_api_coexistence(tmp_path: Path) -> None:
    static_dir = tmp_path / "static"
    static_dir.mkdir()
    (static_dir / "index.html").write_text("<html><body>Wrangler SPA</body></html>", encoding="utf-8")

    app = create_app(db_path=str(tmp_path / "wrangler.db"), static_dir=str(static_dir))
    client = TestClient(app)

    root_res = client.get("/")
    assert root_res.status_code == 200
    assert "Wrangler SPA" in root_res.text

    health_res = client.get("/api/health")
    assert health_res.status_code == 200
    assert health_res.json() == {"status": "ok"}

    missing_api_res = client.get("/api/does-not-exist")
    assert missing_api_res.status_code == 404


def test_target_schema_and_infer_reject_unsafe_prototype_segments(tmp_path: Path) -> None:
    import pytest
    from backend.app.mapping.infer import infer_fields_from_sample

    client = make_client(tmp_path)

    for unsafe_path in ("__proto__", "constructor", "prototype", "order.__proto__.id", "a.constructor.b"):
        create_res = client.post(
            "/api/schemas",
            json={
                "name": "Unsafe Schema",
                "fields": [{"path": unsafe_path, "type": "string", "required": True, "default": None}],
            },
        )
        assert create_res.status_code == 422

        transform_res = client.post(
            "/api/transform/preview",
            json={
                "fields": [{"path": unsafe_path, "type": "string", "required": False, "default": None}],
                "tables": [],
            },
        )
        assert transform_res.status_code == 422

    for bad_sample in (
        {"__proto__": {"polluted": "yes"}},
        {"nested": {"constructor": "bad"}},
        [{"prototype": {"x": 1}}],
        {"order": {"a.__proto__": "bad"}},
    ):
        with pytest.raises(ValueError):
            infer_fields_from_sample(bad_sample)

        infer_res = client.post("/api/schemas/infer", json={"sample": bad_sample})
        assert infer_res.status_code == 422


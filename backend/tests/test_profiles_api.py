from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.main import create_app


def make_client(tmp_path: Path) -> TestClient:
    db_path = tmp_path / "mapsheet.db"
    app = create_app(db_path=str(db_path))
    return TestClient(app)


def test_mapping_profile_crud_filtering_and_persistence(tmp_path: Path) -> None:
    db_path = tmp_path / "mapsheet.db"
    client = TestClient(create_app(db_path=str(db_path)))

    # Starts empty
    res = client.get("/api/profiles")
    assert res.status_code == 200
    assert res.json() == []

    # Create two profiles for different Target Schemas
    profile_a_payload = {
        "name": "Vendor A Monthly",
        "schema_id": "schema-1",
        "source_headers": ["SKU", "Brand", "Model", "Price"],
        "mappings": [
            {
                "target_path": "product.sku",
                "source_columns": ["SKU"],
                "separator": " ",
                "constant_value": None,
                "use_constant": False,
                "trim": True,
                "casing": "upper",
                "date_format": None,
                "default_value": None,
            },
            {
                "target_path": "product.full_title",
                "source_columns": ["Brand", "Model"],
                "separator": " - ",
                "constant_value": None,
                "use_constant": False,
                "trim": True,
                "casing": "none",
                "date_format": None,
                "default_value": None,
            },
        ],
    }
    create_a = client.post("/api/profiles", json=profile_a_payload)
    assert create_a.status_code == 201
    created_a = create_a.json()
    assert created_a["id"]
    assert created_a["name"] == "Vendor A Monthly"
    assert created_a["schema_id"] == "schema-1"
    assert created_a["source_headers"] == ["SKU", "Brand", "Model", "Price"]
    assert len(created_a["mappings"]) == 2

    profile_b_payload = {
        "name": "Vendor B Invoices",
        "schema_id": "schema-2",
        "source_headers": ["InvoiceNo", "Total"],
        "mappings": [],
    }
    create_b = client.post("/api/profiles", json=profile_b_payload)
    assert create_b.status_code == 201

    # Persists across a fresh app instance pointing at the same SQLite DB
    fresh_client = TestClient(create_app(db_path=str(db_path)))
    all_res = fresh_client.get("/api/profiles")
    assert all_res.status_code == 200
    assert len(all_res.json()) == 2

    # Filter by schema_id
    filtered_res = fresh_client.get("/api/profiles", params={"schema_id": "schema-1"})
    assert filtered_res.status_code == 200
    assert len(filtered_res.json()) == 1
    assert filtered_res.json()[0]["id"] == created_a["id"]

    # Get single profile
    get_res = fresh_client.get(f"/api/profiles/{created_a['id']}")
    assert get_res.status_code == 200
    assert get_res.json()["name"] == "Vendor A Monthly"

    # Update profile
    update_payload = {
        **profile_a_payload,
        "name": "Vendor A Monthly v2",
        "source_headers": ["SKU", "Brand", "Model", "Price", "Currency"],
    }
    update_res = fresh_client.put(f"/api/profiles/{created_a['id']}", json=update_payload)
    assert update_res.status_code == 200
    assert update_res.json()["name"] == "Vendor A Monthly v2"
    assert update_res.json()["source_headers"][-1] == "Currency"

    # Delete profile
    del_res = fresh_client.delete(f"/api/profiles/{created_a['id']}")
    assert del_res.status_code == 204
    assert fresh_client.get(f"/api/profiles/{created_a['id']}").status_code == 404


def test_match_profiles_exact_partial_threshold_ranking_and_column_drift(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    # Profile 1: 5 expected headers -> 5/5 = 100% match against incoming
    p_exact = client.post(
        "/api/profiles",
        json={
            "name": "Exact Match Vendor",
            "schema_id": "schema-1",
            "source_headers": ["SKU", "Brand", "Model", "Price", "Listed"],
            "mappings": [],
        },
    ).json()

    # Profile 2: 5 expected headers -> 4/5 = 80% match (1 missing: "OldTag")
    p_high = client.post(
        "/api/profiles",
        json={
            "name": "High Overlap Vendor",
            "schema_id": "schema-1",
            "source_headers": ["SKU", "Brand", "Model", "Price", "OldTag"],
            "mappings": [],
        },
    ).json()

    # Profile 3: 5 expected headers -> 3/5 = 60% match (at threshold)
    p_threshold = client.post(
        "/api/profiles",
        json={
            "name": "Threshold Vendor",
            "schema_id": "schema-1",
            "source_headers": ["SKU", "Brand", "Model", "LegacyA", "LegacyB"],
            "mappings": [],
        },
    ).json()

    # Profile 4: 5 expected headers -> 2/5 = 40% match (< 60%, must be excluded)
    client.post(
        "/api/profiles",
        json={
            "name": "Low Overlap Vendor",
            "schema_id": "schema-1",
            "source_headers": ["SKU", "Brand", "Other1", "Other2", "Other3"],
            "mappings": [],
        },
    )

    # Profile 5: 100% header match, but belongs to a DIFFERENT Target Schema (must be excluded)
    client.post(
        "/api/profiles",
        json={
            "name": "Other Schema Profile",
            "schema_id": "schema-other",
            "source_headers": ["SKU", "Brand", "Model", "Price", "Listed"],
            "mappings": [],
        },
    )

    # Incoming Source Table has an extra new column "Warehouse"
    match_res = client.post(
        "/api/profiles/match",
        json={
            "schema_id": "schema-1",
            "source_headers": ["SKU", "Brand", "Model", "Price", "Listed", "Warehouse"],
        },
    )
    assert match_res.status_code == 200
    matches = match_res.json()

    # Ranked descending: 100% -> 80% -> 60%; 40% and other-schema excluded
    assert [m["profile"]["id"] for m in matches] == [
        p_exact["id"],
        p_high["id"],
        p_threshold["id"],
    ]

    assert matches[0]["overlap_percent"] == 100
    assert matches[0]["score"] == 1.0
    assert matches[0]["missing_columns"] == []
    assert matches[0]["new_columns"] == ["Warehouse"]

    assert matches[1]["overlap_percent"] == 80
    assert matches[1]["score"] == 0.8
    assert matches[1]["missing_columns"] == ["OldTag"]
    assert matches[1]["new_columns"] == ["Listed", "Warehouse"]

    assert matches[2]["overlap_percent"] == 60
    assert matches[2]["score"] == 0.6
    assert matches[2]["missing_columns"] == ["LegacyA", "LegacyB"]
    assert matches[2]["new_columns"] == ["Price", "Listed", "Warehouse"]


def test_profile_json_export_import_roundtrip(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    original = client.post(
        "/api/profiles",
        json={
            "name": "Exportable Vendor",
            "schema_id": "schema-1",
            "source_headers": ["SKU", "Price"],
            "mappings": [
                {
                    "target_path": "product.sku",
                    "source_columns": ["SKU"],
                    "separator": " ",
                    "constant_value": None,
                    "use_constant": False,
                    "trim": True,
                    "casing": "none",
                    "date_format": None,
                    "default_value": None,
                }
            ],
        },
    ).json()

    # Re-importing the exported JSON payload as a new profile preserves headers and mappings
    imported_payload = {
        "name": f"{original['name']} (Imported)",
        "schema_id": original["schema_id"],
        "source_headers": original["source_headers"],
        "mappings": original["mappings"],
    }
    imported_res = client.post("/api/profiles", json=imported_payload)
    assert imported_res.status_code == 201
    imported = imported_res.json()
    assert imported["id"] != original["id"]
    assert imported["source_headers"] == original["source_headers"]
    assert imported["mappings"] == original["mappings"]

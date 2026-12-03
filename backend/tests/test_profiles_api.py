from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.main import create_app


def make_client(tmp_path: Path) -> TestClient:
    db_path = tmp_path / "wrangler.db"
    app = create_app(db_path=str(db_path))
    return TestClient(app)


def test_mapping_profile_crud_filtering_and_persistence(tmp_path: Path) -> None:
    db_path = tmp_path / "wrangler.db"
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


def test_mapping_profile_persists_cleanup_rules_across_crud_and_match(tmp_path: Path) -> None:
    db_path = tmp_path / "wrangler.db"
    client = TestClient(create_app(db_path=str(db_path)))

    column_rules = [
        {"column": "Status", "value": "Discontinued", "match_empty": False},
        {"column": "SKU", "value": "", "match_empty": True},
    ]
    merge_rules = {
        "default_vertical": "fill",
        "default_horizontal": "ignore_row",
        "column_overrides": {"Notes": "keep_blank"},
        "region_overrides": {"A3:A5": "fill"},
    }

    # Manual row-number/range ignores are session-only and must never be persisted on profiles
    create_res = client.post(
        "/api/profiles",
        json={
            "name": "Vendor Cleanup Profile",
            "schema_id": "schema-1",
            "source_headers": ["SKU", "Status", "Notes", "Price", "Category"],
            "mappings": [],
            "column_ignore_rules": column_rules,
            "merge_rules": merge_rules,
            "manual_rows": [2, 9],
            "manual_ranges": "12-15",
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["column_ignore_rules"] == column_rules
    assert created["merge_rules"] == merge_rules
    assert "manual_rows" not in created
    assert "manual_ranges" not in created

    # Verify persistence across a fresh app instance + GET + auto-match (>= 60% overlap)
    fresh_client = TestClient(create_app(db_path=str(db_path)))
    fetched = fresh_client.get(f"/api/profiles/{created['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["column_ignore_rules"] == column_rules
    assert fetched.json()["merge_rules"] == merge_rules

    match_res = fresh_client.post(
        "/api/profiles/match",
        json={
            "schema_id": "schema-1",
            "source_headers": ["SKU", "Status", "Notes", "Warehouse"],
        },
    )
    assert match_res.status_code == 200
    matches = match_res.json()
    assert len(matches) == 1
    assert matches[0]["overlap_percent"] == 60
    assert matches[0]["profile"]["column_ignore_rules"] == column_rules
    assert matches[0]["profile"]["merge_rules"] == merge_rules

    # Update cleanup rules on the existing profile
    updated_column_rules = [{"column": "Status", "value": "Archived", "match_empty": False}]
    updated_merge_rules = {
        "default_vertical": "keep_blank",
        "default_horizontal": "ignore_row",
        "column_overrides": {},
        "region_overrides": {},
    }
    update_res = fresh_client.put(
        f"/api/profiles/{created['id']}",
        json={
            "name": "Vendor Cleanup Profile v2",
            "schema_id": "schema-1",
            "source_headers": ["SKU", "Status", "Notes", "Price", "Category"],
            "mappings": [],
            "column_ignore_rules": updated_column_rules,
            "merge_rules": updated_merge_rules,
        },
    )
    assert update_res.status_code == 200
    assert update_res.json()["column_ignore_rules"] == updated_column_rules
    assert update_res.json()["merge_rules"] == updated_merge_rules


def test_sqlite_startup_auto_migrates_legacy_mapping_profiles_table(tmp_path: Path) -> None:
    import sqlite3

    db_path = tmp_path / "legacy_wrangler.db"
    with sqlite3.connect(str(db_path)) as conn:
        conn.execute(
            """
            CREATE TABLE mapping_profiles (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                schema_id TEXT NOT NULL,
                source_headers_json TEXT NOT NULL,
                mappings_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            INSERT INTO mapping_profiles (
                id, name, schema_id, source_headers_json, mappings_json, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "legacy-profile-1",
                "Legacy Vendor Profile",
                "schema-1",
                '["SKU", "Price", "Status"]',
                "[]",
                "2026-01-01T00:00:00+00:00",
                "2026-01-01T00:00:00+00:00",
            ),
        )
        conn.commit()

    # Booting the app against the legacy SQLite DB must auto-migrate cleanly
    client = TestClient(create_app(db_path=str(db_path)))

    list_res = client.get("/api/profiles")
    assert list_res.status_code == 200
    profiles = list_res.json()
    assert len(profiles) == 1
    assert profiles[0]["id"] == "legacy-profile-1"
    assert profiles[0]["name"] == "Legacy Vendor Profile"
    assert profiles[0]["column_ignore_rules"] == []
    assert profiles[0]["merge_rules"] is None

    # Updating the migrated profile with cleanup rules must persist cleanly
    new_column_rules = [{"column": "Status", "value": "TBD", "match_empty": False}]
    new_merge_rules = {
        "default_vertical": "fill",
        "default_horizontal": "ignore_row",
        "column_overrides": {},
        "region_overrides": {},
    }
    put_res = client.put(
        "/api/profiles/legacy-profile-1",
        json={
            "name": "Legacy Vendor Profile",
            "schema_id": "schema-1",
            "source_headers": ["SKU", "Price", "Status"],
            "mappings": [],
            "column_ignore_rules": new_column_rules,
            "merge_rules": new_merge_rules,
        },
    )
    assert put_res.status_code == 200
    assert put_res.json()["column_ignore_rules"] == new_column_rules
    assert put_res.json()["merge_rules"] == new_merge_rules

    # Re-reading from a fresh app instance confirms durable migration
    fresh_client = TestClient(create_app(db_path=str(db_path)))
    get_res = fresh_client.get("/api/profiles/legacy-profile-1")
    assert get_res.status_code == 200
    assert get_res.json()["column_ignore_rules"] == new_column_rules
    assert get_res.json()["merge_rules"] == new_merge_rules


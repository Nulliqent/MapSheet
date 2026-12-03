from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class ProfileRepository:
    """SQLite persistence for Mapping Profiles (auto-initialized on startup)."""

    def __init__(self, db_path: str) -> None:
        self._db_path = db_path
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self._db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS mapping_profiles (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    schema_id TEXT NOT NULL,
                    source_headers_json TEXT NOT NULL,
                    mappings_json TEXT NOT NULL,
                    column_ignore_rules_json TEXT NOT NULL DEFAULT '[]',
                    merge_rules_json TEXT NOT NULL DEFAULT '{}',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            cols = {
                row["name"]
                for row in conn.execute("PRAGMA table_info(mapping_profiles)").fetchall()
            }
            if "column_ignore_rules_json" not in cols:
                conn.execute(
                    "ALTER TABLE mapping_profiles ADD COLUMN column_ignore_rules_json TEXT NOT NULL DEFAULT '[]'"
                )
            if "merge_rules_json" not in cols:
                conn.execute(
                    "ALTER TABLE mapping_profiles ADD COLUMN merge_rules_json TEXT NOT NULL DEFAULT '{}'"
                )
            conn.commit()

    def _row_to_dict(self, row: sqlite3.Row) -> dict[str, Any]:
        merge_raw = row["merge_rules_json"] if "merge_rules_json" in row.keys() else "{}"
        ignore_raw = (
            row["column_ignore_rules_json"] if "column_ignore_rules_json" in row.keys() else "[]"
        )
        parsed_merge = json.loads(merge_raw) if merge_raw else {}
        return {
            "id": row["id"],
            "name": row["name"],
            "schema_id": row["schema_id"],
            "source_headers": json.loads(row["source_headers_json"]),
            "mappings": json.loads(row["mappings_json"]),
            "column_ignore_rules": json.loads(ignore_raw) if ignore_raw else [],
            "merge_rules": parsed_merge if parsed_merge else None,
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    def list_profiles(self, schema_id: str | None = None) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if schema_id:
                rows = conn.execute(
                    """
                    SELECT id, name, schema_id, source_headers_json, mappings_json,
                           column_ignore_rules_json, merge_rules_json, created_at, updated_at
                    FROM mapping_profiles
                    WHERE schema_id = ?
                    ORDER BY updated_at DESC
                    """,
                    (schema_id,),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT id, name, schema_id, source_headers_json, mappings_json,
                           column_ignore_rules_json, merge_rules_json, created_at, updated_at
                    FROM mapping_profiles
                    ORDER BY updated_at DESC
                    """
                ).fetchall()
        return [self._row_to_dict(row) for row in rows]

    def get_profile(self, profile_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT id, name, schema_id, source_headers_json, mappings_json,
                       column_ignore_rules_json, merge_rules_json, created_at, updated_at
                FROM mapping_profiles
                WHERE id = ?
                """,
                (profile_id,),
            ).fetchone()
        return self._row_to_dict(row) if row else None

    def create_profile(
        self,
        name: str,
        schema_id: str,
        source_headers: list[str],
        mappings: list[dict[str, Any]],
        column_ignore_rules: list[dict[str, Any]] | None = None,
        merge_rules: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        profile_id = str(uuid.uuid4())
        now = _utc_now_iso()
        ignore_rules = column_ignore_rules or []
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO mapping_profiles (
                    id, name, schema_id, source_headers_json, mappings_json,
                    column_ignore_rules_json, merge_rules_json, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    profile_id,
                    name,
                    schema_id,
                    json.dumps(source_headers),
                    json.dumps(mappings),
                    json.dumps(ignore_rules),
                    json.dumps(merge_rules or {}),
                    now,
                    now,
                ),
            )
            conn.commit()
        return {
            "id": profile_id,
            "name": name,
            "schema_id": schema_id,
            "source_headers": source_headers,
            "mappings": mappings,
            "column_ignore_rules": ignore_rules,
            "merge_rules": merge_rules,
            "created_at": now,
            "updated_at": now,
        }

    def update_profile(
        self,
        profile_id: str,
        name: str,
        schema_id: str,
        source_headers: list[str],
        mappings: list[dict[str, Any]],
        column_ignore_rules: list[dict[str, Any]] | None = None,
        merge_rules: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        existing = self.get_profile(profile_id)
        if not existing:
            return None
        now = _utc_now_iso()
        ignore_rules = column_ignore_rules or []
        with self._connect() as conn:
            conn.execute(
                """
                UPDATE mapping_profiles
                SET name = ?, schema_id = ?, source_headers_json = ?, mappings_json = ?,
                    column_ignore_rules_json = ?, merge_rules_json = ?, updated_at = ?
                WHERE id = ?
                """,
                (
                    name,
                    schema_id,
                    json.dumps(source_headers),
                    json.dumps(mappings),
                    json.dumps(ignore_rules),
                    json.dumps(merge_rules or {}),
                    now,
                    profile_id,
                ),
            )
            conn.commit()
        return {
            "id": profile_id,
            "name": name,
            "schema_id": schema_id,
            "source_headers": source_headers,
            "mappings": mappings,
            "column_ignore_rules": ignore_rules,
            "merge_rules": merge_rules,
            "created_at": existing["created_at"],
            "updated_at": now,
        }

    def delete_profile(self, profile_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM mapping_profiles WHERE id = ?", (profile_id,))
            conn.commit()
        return cur.rowcount > 0

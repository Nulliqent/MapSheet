from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class SchemaRepository:
    """SQLite persistence for Target Schemas (auto-initialized on startup)."""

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
                CREATE TABLE IF NOT EXISTS target_schemas (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    fields_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.commit()

    def _row_to_dict(self, row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"],
            "name": row["name"],
            "fields": json.loads(row["fields_json"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    def list_schemas(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, name, fields_json, created_at, updated_at FROM target_schemas ORDER BY updated_at DESC"
            ).fetchall()
        return [self._row_to_dict(row) for row in rows]

    def get_schema(self, schema_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT id, name, fields_json, created_at, updated_at FROM target_schemas WHERE id = ?",
                (schema_id,),
            ).fetchone()
        return self._row_to_dict(row) if row else None

    def create_schema(self, name: str, fields: list[dict[str, Any]]) -> dict[str, Any]:
        schema_id = str(uuid.uuid4())
        now = _utc_now_iso()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO target_schemas (id, name, fields_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (schema_id, name, json.dumps(fields), now, now),
            )
            conn.commit()
        return {
            "id": schema_id,
            "name": name,
            "fields": fields,
            "created_at": now,
            "updated_at": now,
        }

    def update_schema(self, schema_id: str, name: str, fields: list[dict[str, Any]]) -> dict[str, Any] | None:
        existing = self.get_schema(schema_id)
        if not existing:
            return None
        now = _utc_now_iso()
        with self._connect() as conn:
            conn.execute(
                """
                UPDATE target_schemas
                SET name = ?, fields_json = ?, updated_at = ?
                WHERE id = ?
                """,
                (name, json.dumps(fields), now, schema_id),
            )
            conn.commit()
        return {
            "id": schema_id,
            "name": name,
            "fields": fields,
            "created_at": existing["created_at"],
            "updated_at": now,
        }

    def delete_schema(self, schema_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM target_schemas WHERE id = ?", (schema_id,))
            conn.commit()
        return cur.rowcount > 0

"""Unit tests for DuckDB initialization and schema management."""

from __future__ import annotations

from pathlib import Path

import pytest

from da03.storage.duckdb_manager import DEFAULT_SCHEMAS, DuckDBManager


def test_duckdb_initialize_creates_schemas_and_metadata_table(temp_db_path: Path) -> None:
    manager = DuckDBManager(temp_db_path)
    existing_schemas = manager.initialize()

    assert temp_db_path.exists()
    for schema in DEFAULT_SCHEMAS:
        assert schema in existing_schemas

    with manager.connect(read_only=True) as conn:
        tables = conn.execute(
            """
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = 'raw_meta'
            """
        ).fetchall()
    assert ("ingestion_runs",) in tables


def test_duckdb_initialize_is_idempotent(temp_db_path: Path) -> None:
    manager = DuckDBManager(temp_db_path)
    first = manager.initialize()
    second = manager.initialize()
    assert first == second


def test_duckdb_initialize_rejects_invalid_schema_name(temp_db_path: Path) -> None:
    manager = DuckDBManager(temp_db_path, schemas=["valid_schema", "bad-schema; DROP TABLE x"])
    with pytest.raises(ValueError, match="Invalid schema identifier"):
        manager.initialize()

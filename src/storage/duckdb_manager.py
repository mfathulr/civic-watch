"""DuckDB connection management and schema initialization for Civic Watch."""

from __future__ import annotations

import logging
import re
from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from pathlib import Path

import duckdb

logger = logging.getLogger(__name__)

_VALID_SCHEMA_RE = re.compile(r"^[a-z][a-z0-9_]*$")

DEFAULT_SCHEMAS: tuple[str, ...] = (
    "raw_meta",
    "staging",
    "intermediate",
    "dimensions",
    "facts",
    "marts",
    "validation",
)


class DuckDBManager:
    """Manages connections and idempotent initialization for the local DuckDB database."""

    def __init__(self, db_path: Path | str, schemas: Sequence[str] = DEFAULT_SCHEMAS) -> None:
        self.db_path = Path(db_path)
        self.schemas = tuple(schemas)

    @contextmanager
    def connect(self, read_only: bool = False) -> Iterator[duckdb.DuckDBPyConnection]:
        """Yield a managed DuckDB connection."""
        if not read_only:
            self.db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = duckdb.connect(str(self.db_path), read_only=read_only)
        try:
            yield conn
        finally:
            conn.close()

    def initialize(self) -> list[str]:
        """Create configured schemas and ingestion metadata tables idempotently.

        Returns:
            List of schema names verified in the database.
        """
        for schema in self.schemas:
            if not _VALID_SCHEMA_RE.match(schema):
                raise ValueError(f"Invalid schema identifier: {schema!r}")

        with self.connect(read_only=False) as conn:
            for schema in self.schemas:
                conn.execute(f"CREATE SCHEMA IF NOT EXISTS {schema}")

            if "raw_meta" in self.schemas:
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS raw_meta.ingestion_runs (
                        run_id VARCHAR PRIMARY KEY,
                        source_dataset_id VARCHAR NOT NULL,
                        ingestion_mode VARCHAR NOT NULL,
                        extraction_started_at TIMESTAMP NOT NULL,
                        extraction_completed_at TIMESTAMP,
                        requested_date_start VARCHAR,
                        requested_date_end VARCHAR,
                        record_count BIGINT DEFAULT 0,
                        file_path VARCHAR,
                        file_checksum VARCHAR,
                        ingestion_status VARCHAR NOT NULL,
                        schema_version VARCHAR NOT NULL
                    )
                    """
                )

            rows = conn.execute(
                """
                SELECT schema_name
                FROM information_schema.schemata
                WHERE catalog_name = current_database()
                ORDER BY schema_name
                """
            ).fetchall()

        existing = [row[0] for row in rows]
        logger.info("Initialized DuckDB at %s with schemas: %s", self.db_path, ", ".join(self.schemas))
        return existing

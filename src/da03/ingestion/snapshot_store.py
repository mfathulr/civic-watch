"""Immutable Parquet snapshot storage and DuckDB ingestion metadata tracking."""

from __future__ import annotations

import hashlib
import logging
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

import pandas as pd

from da03.storage.duckdb_manager import DuckDBManager

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class SnapshotArtifact:
    """Represents a persisted raw Parquet snapshot file."""

    file_path: Path
    record_count: int
    file_checksum: str
    partition_label: str


@dataclass(frozen=True)
class IngestionRunRecord:
    """Metadata record persisted to raw_meta.ingestion_runs."""

    run_id: str
    source_dataset_id: str
    ingestion_mode: str
    extraction_started_at: datetime
    extraction_completed_at: datetime | None
    requested_date_start: str | None
    requested_date_end: str | None
    record_count: int
    file_path: str | None
    file_checksum: str | None
    ingestion_status: str
    schema_version: str


def compute_sha256(file_path: Path, chunk_size: int = 65536) -> str:
    """Compute SHA-256 hex digest of a file."""
    hasher = hashlib.sha256()
    with file_path.open("rb") as handle:
        while chunk := handle.read(chunk_size):
            hasher.update(chunk)
    return hasher.hexdigest()


def write_partitioned_service_requests(
    df: pd.DataFrame,
    raw_dir: Path,
    run_id: str,
) -> list[SnapshotArtifact]:
    """Write service request records into immutable year/month partitioned Parquet snapshots."""
    if df.empty:
        return []

    work_df = df.copy()
    parsed_dates = pd.to_datetime(work_df["created_date"], errors="coerce")
    work_df["_part_year"] = parsed_dates.dt.year.fillna(0).astype(int)
    work_df["_part_month"] = parsed_dates.dt.month.fillna(0).astype(int)

    artifacts: list[SnapshotArtifact] = []
    base_dir = raw_dir / "service_requests"

    for (year_val, month_val), group in work_df.groupby(["_part_year", "_part_month"], sort=True):
        part_label = f"year={year_val:04d}/month={month_val:02d}"
        out_dir = base_dir / f"year={year_val:04d}" / f"month={month_val:02d}"
        out_dir.mkdir(parents=True, exist_ok=True)
        out_path = out_dir / f"snapshot_{run_id}.parquet"

        clean_group = group.drop(columns=["_part_year", "_part_month"])
        clean_group.to_parquet(out_path, index=False)
        checksum = compute_sha256(out_path)
        artifacts.append(
            SnapshotArtifact(
                file_path=out_path,
                record_count=len(clean_group),
                file_checksum=checksum,
                partition_label=part_label,
            )
        )
        logger.info("Wrote %d rows to %s (sha256=%s...)", len(clean_group), out_path, checksum[:12])

    return artifacts


def write_sla_snapshot(
    df: pd.DataFrame,
    raw_dir: Path,
    run_id: str,
) -> SnapshotArtifact:
    """Write Official SLA records to an immutable Parquet snapshot."""
    out_dir = raw_dir / "sla"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"sla_snapshot_{run_id}.parquet"
    df.to_parquet(out_path, index=False)
    checksum = compute_sha256(out_path)
    logger.info("Wrote %d SLA rows to %s (sha256=%s...)", len(df), out_path, checksum[:12])
    return SnapshotArtifact(
        file_path=out_path,
        record_count=len(df),
        file_checksum=checksum,
        partition_label="sla",
    )


class IngestionMetadataTracker:
    """Persists and queries ingestion run metadata in DuckDB raw_meta.ingestion_runs."""

    def __init__(self, db_manager: DuckDBManager) -> None:
        self.db_manager = db_manager

    def record_run(self, record: IngestionRunRecord) -> None:
        """Insert or replace an ingestion run record in raw_meta.ingestion_runs."""
        with self.db_manager.connect(read_only=False) as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO raw_meta.ingestion_runs (
                    run_id,
                    source_dataset_id,
                    ingestion_mode,
                    extraction_started_at,
                    extraction_completed_at,
                    requested_date_start,
                    requested_date_end,
                    record_count,
                    file_path,
                    file_checksum,
                    ingestion_status,
                    schema_version
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    record.run_id,
                    record.source_dataset_id,
                    record.ingestion_mode,
                    record.extraction_started_at,
                    record.extraction_completed_at,
                    record.requested_date_start,
                    record.requested_date_end,
                    record.record_count,
                    record.file_path,
                    record.file_checksum,
                    record.ingestion_status,
                    record.schema_version,
                ],
            )

    def get_last_successful_end_date(self, source_dataset_id: str) -> str | None:
        """Return the latest requested_date_end among SUCCEEDED runs for a dataset."""
        with self.db_manager.connect(read_only=True) as conn:
            row = conn.execute(
                """
                SELECT MAX(requested_date_end)
                FROM raw_meta.ingestion_runs
                WHERE source_dataset_id = ?
                  AND ingestion_status = 'SUCCEEDED'
                  AND requested_date_end IS NOT NULL
                """,
                [source_dataset_id],
            ).fetchone()
        return str(row[0]) if row and row[0] is not None else None

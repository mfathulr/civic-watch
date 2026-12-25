"""Unit tests for Parquet snapshot storage, metadata tracking, and date window resolution."""

from __future__ import annotations

from datetime import UTC, date, datetime
from pathlib import Path

import pandas as pd
import pytest

from da03.ingestion.pipeline import resolve_date_window
from da03.ingestion.snapshot_store import (
    IngestionMetadataTracker,
    IngestionRunRecord,
    compute_sha256,
    write_partitioned_service_requests,
    write_sla_snapshot,
)
from da03.storage.duckdb_manager import DuckDBManager


def test_write_partitioned_service_requests_splits_by_year_month(tmp_path: Path) -> None:
    df = pd.DataFrame(
        {
            "unique_key": ["1", "2", "3"],
            "created_date": [
                "2026-11-30T23:00:00.000",
                "2026-12-01T01:00:00.000",
                "2026-12-15T12:00:00.000",
            ],
        }
    )
    artifacts = write_partitioned_service_requests(df, raw_dir=tmp_path, run_id="test_run_01")
    assert len(artifacts) == 2
    assert {a.partition_label for a in artifacts} == {"year=2026/month=11", "year=2026/month=12"}
    assert sum(a.record_count for a in artifacts) == 3
    for art in artifacts:
        assert art.file_path.exists()
        assert art.file_checksum == compute_sha256(art.file_path)


def test_write_sla_snapshot_and_metadata_tracker(temp_db_path: Path, tmp_path: Path) -> None:
    db_manager = DuckDBManager(temp_db_path)
    db_manager.initialize()
    tracker = IngestionMetadataTracker(db_manager)

    sla_df = pd.DataFrame({"agency": ["NYPD"], "problem": ["Noise"], "sla_days": ["8 hours"]})
    art = write_sla_snapshot(sla_df, raw_dir=tmp_path, run_id="sla_run_01")
    assert art.record_count == 1

    now = datetime.now(tz=UTC).replace(tzinfo=None)
    tracker.record_run(
        IngestionRunRecord(
            run_id="sr_initial_01",
            source_dataset_id="erm2-nwe9",
            ingestion_mode="initial",
            extraction_started_at=now,
            extraction_completed_at=now,
            requested_date_start="2026-12-01T00:00:00.000",
            requested_date_end="2026-12-15T00:00:00.000",
            record_count=100,
            file_path=str(art.file_path),
            file_checksum=art.file_checksum,
            ingestion_status="SUCCEEDED",
            schema_version="v1.0",
        )
    )
    assert tracker.get_last_successful_end_date("erm2-nwe9") == "2026-12-15T00:00:00.000"


def test_resolve_date_window_incremental_uses_overlap() -> None:
    start_iso, end_iso = resolve_date_window(
        mode="incremental",
        start_date=None,
        end_date="2026-12-24",
        last_successful_end="2026-12-20T00:00:00.000",
        overlap_days=7,
    )
    assert start_iso == "2026-12-13T00:00:00.000"
    assert end_iso == "2026-12-24T00:00:00.000"


def test_resolve_date_window_rejects_inverted_range() -> None:
    with pytest.raises(ValueError, match="Invalid extraction window"):
        resolve_date_window(
            mode="initial",
            start_date="2026-12-24",
            end_date="2026-12-20",
            last_successful_end=None,
            today=date(2026, 12, 25),
        )

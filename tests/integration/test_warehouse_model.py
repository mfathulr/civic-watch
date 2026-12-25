"""Integration tests for Phase 04 dimensional model, referential integrity, and historical backlog."""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from da03.quality.checks import run_staging_sql
from da03.storage.duckdb_manager import DuckDBManager
from da03.transformation.warehouse_builder import (
    build_analytical_warehouse,
    validate_warehouse_integrity,
)


def _create_lifecycle_fixture(tmp_path: Path) -> tuple[str, str]:
    sr_dir = tmp_path / "raw" / "service_requests" / "year=2026" / "month=12"
    sr_dir.mkdir(parents=True, exist_ok=True)
    sla_dir = tmp_path / "raw" / "sla"
    sla_dir.mkdir(parents=True, exist_ok=True)

    # Request A: created Dec 1, closed Dec 3 -> must be open on Dec 1 & Dec 2, closed on Dec 3
    # Request B: created Dec 2, still open -> must be open on Dec 2 & Dec 3
    sr_df = pd.DataFrame(
        [
            {
                "unique_key": "A1",
                "created_date": "2026-12-01T09:00:00.000",
                "closed_date": "2026-12-03T15:00:00.000",
                "status": "Closed",
                "agency": "NYPD",
                "agency_name": "New York City Police Department",
                "complaint_type": "Illegal Parking",
                "descriptor": "Blocked Hydrant",
                "descriptor_2": None,
                "borough": "BROOKLYN",
                "incident_zip": "11201",
                "latitude": 40.693,
                "longitude": -73.989,
                "location": None,
                "council_district": "33",
                "police_precinct": "Precinct 84",
            },
            {
                "unique_key": "B1",
                "created_date": "2026-12-02T10:00:00.000",
                "closed_date": None,
                "status": "Open",
                "agency": "NYPD",
                "agency_name": "New York City Police Department",
                "complaint_type": "Illegal Parking",
                "descriptor": "Blocked Hydrant",
                "descriptor_2": None,
                "borough": "BROOKLYN",
                "incident_zip": "11201",
                "latitude": 40.693,
                "longitude": -73.989,
                "location": None,
                "council_district": "33",
                "police_precinct": "Precinct 84",
            },
            {
                "unique_key": "C1",
                "created_date": "2026-12-03T11:00:00.000",
                "closed_date": "2026-12-03T12:00:00.000",
                "status": "Closed",
                "agency": "NYPD",
                "agency_name": "New York City Police Department",
                "complaint_type": "Illegal Parking",
                "descriptor": "Blocked Hydrant",
                "descriptor_2": None,
                "borough": "MANHATTAN",
                "incident_zip": "10001",
                "latitude": 40.750,
                "longitude": -73.997,
                "location": None,
                "council_district": "3",
                "police_precinct": "Precinct 14",
            },
        ]
    )
    sr_df.to_parquet(sr_dir / "snapshot_sr_initial_20261204T000000Z_aaa111.parquet", index=False)

    sla_df = pd.DataFrame(
        [
            {
                "agency": "New York City Police Department",
                "problem": "Illegal Parking",
                "problem_details": "Blocked Hydrant",
                "additional_details": None,
                "sla_days": "8 hours",
            }
        ]
    )
    sla_df.to_parquet(sla_dir / "sla_snapshot_sla_initial_20261204T000000Z_bbb222.parquet", index=False)

    return (
        (tmp_path / "raw" / "service_requests" / "year=*" / "month=*" / "snapshot_*.parquet").as_posix(),
        (tmp_path / "raw" / "sla" / "sla_snapshot_*.parquet").as_posix(),
    )


def test_warehouse_build_integrity_and_historical_backlog(
    repo_root: Path,
    temp_db_path: Path,
    tmp_path: Path,
) -> None:
    sr_glob, sla_glob = _create_lifecycle_fixture(tmp_path)
    db_manager = DuckDBManager(temp_db_path)

    run_staging_sql(
        db_manager=db_manager,
        sql_dir=repo_root / "sql",
        sr_parquet_glob=sr_glob,
        sla_parquet_glob=sla_glob,
    )
    counts = build_analytical_warehouse(db_manager=db_manager, sql_dir=repo_root / "sql")
    assert counts["facts.fact_service_request"] == 3
    assert counts["dimensions.dim_agency"] == 1
    assert counts["dimensions.dim_sla"] == 2  # 1 official rule + 1 UNMAPPED sentinel

    integrity = validate_warehouse_integrity(db_manager=db_manager)
    assert integrity["all_passed"] is True

    # Verify timestamp-based historical backlog reconstruction on Dec 1, Dec 2, Dec 3
    with db_manager.connect(read_only=True) as conn:
        backlog_rows = conn.execute(
            """
            SELECT snapshot_date_key, open_backlog_count, new_requests_on_date, closed_requests_on_date
            FROM facts.fact_daily_agency_backlog
            ORDER BY snapshot_date_key
            """
        ).fetchall()

    # Dec 1: A1 created, not closed -> open=1, new=1, closed=0
    # Dec 2: B1 created, A1 still open -> open=2, new=1, closed=0
    # Dec 3: C1 created & closed, A1 closed -> only B1 remains open -> open=1, new=1, closed=2
    assert backlog_rows == [
        (20261201, 1, 1, 0),
        (20261202, 2, 1, 0),
        (20261203, 1, 1, 2),
    ]

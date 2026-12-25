"""Shared Pytest fixtures for Civic Watch test suite."""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest


@pytest.fixture
def repo_root() -> Path:
    """Return the repository root directory."""
    return Path(__file__).resolve().parents[1]


@pytest.fixture
def temp_db_path(tmp_path: Path) -> Path:
    """Return an isolated temporary DuckDB database file path."""
    return tmp_path / "test_civic_watch.duckdb"


@pytest.fixture
def lifecycle_parquet_globs(tmp_path: Path) -> tuple[str, str]:
    """Create isolated synthetic service request and SLA Parquet fixtures for lifecycle tests."""
    sr_dir = tmp_path / "raw" / "service_requests" / "year=2026" / "month=12"
    sr_dir.mkdir(parents=True, exist_ok=True)
    sla_dir = tmp_path / "raw" / "sla"
    sla_dir.mkdir(parents=True, exist_ok=True)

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

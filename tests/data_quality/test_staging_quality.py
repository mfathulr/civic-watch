"""Automated staging transformation and data quality tests using isolated synthetic snapshots."""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from da03.quality.checks import run_data_quality_checks, run_staging_sql
from da03.storage.duckdb_manager import DuckDBManager


def _write_synthetic_raw_snapshots(tmp_path: Path) -> tuple[str, str]:
    sr_dir = tmp_path / "raw" / "service_requests" / "year=2026" / "month=12"
    sr_dir.mkdir(parents=True, exist_ok=True)
    sla_dir = tmp_path / "raw" / "sla"
    sla_dir.mkdir(parents=True, exist_ok=True)

    # Older snapshot: request 101 is still Open
    snap_old = pd.DataFrame(
        [
            {
                "unique_key": "101",
                "created_date": "2026-12-01T10:00:00.000",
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
            }
        ]
    )
    snap_old.to_parquet(sr_dir / "snapshot_sr_initial_20261202T000000Z_aaa111.parquet", index=False)

    # Newer snapshot: request 101 is now Closed (within 8h SLA), 102 has negative duration, 103 is UNMAPPED
    snap_new = pd.DataFrame(
        [
            {
                "unique_key": "101",
                "created_date": "2026-12-01T10:00:00.000",
                "closed_date": "2026-12-01T14:00:00.000",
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
                "unique_key": "102",
                "created_date": "2026-12-02T10:00:00.000",
                "closed_date": "2026-12-02T08:00:00.000",
                "status": "Closed",
                "agency": "HPD",
                "agency_name": "Department of Housing Preservation and Development",
                "complaint_type": "HEAT/HOT WATER",
                "descriptor": "ENTIRE BUILDING",
                "descriptor_2": None,
                "borough": "BRONX",
                "incident_zip": "10451",
                "latitude": 40.820,
                "longitude": -73.925,
                "location": None,
                "council_district": "16",
                "police_precinct": "Precinct 44",
            },
            {
                "unique_key": "103",
                "created_date": "2026-12-03T10:00:00.000",
                "closed_date": None,
                "status": "Open",
                "agency": "DOT",
                "agency_name": "Department of Transportation",
                "complaint_type": "Unmapped Novel Issue",
                "descriptor": "Custom Detail",
                "descriptor_2": None,
                "borough": "Invalid Borough",
                "incident_zip": "10001",
                "latitude": 40.750,
                "longitude": -73.997,
                "location": None,
                "council_district": "3",
                "police_precinct": "Precinct 14",
            },
            {
                "unique_key": "104",
                "created_date": "2026-12-03T11:00:00.000",
                "closed_date": "2026-12-03T15:00:00.000",
                "status": "Closed",
                "agency": "HPD",
                "agency_name": "Department of Housing Preservation and Development",
                "complaint_type": "Heat/Hot Water",
                "descriptor": "Entire Building",
                "descriptor_2": "No Heat",
                "borough": "BRONX",
                "incident_zip": "10451",
                "latitude": 40.820,
                "longitude": -73.925,
                "location": None,
                "council_district": "16",
                "police_precinct": "Precinct 44",
            },
        ]
    )
    snap_new.to_parquet(sr_dir / "snapshot_sr_incremental_20261204T000000Z_bbb222.parquet", index=False)

    # SLA snapshot with hours, days, not managed, and a duplicate key
    sla_df = pd.DataFrame(
        [
            {
                "agency": "New York City Police Department",
                "problem": "Illegal Parking",
                "problem_details": "Blocked Hydrant",
                "additional_details": None,
                "sla_days": "8 hours",
            },
            {
                "agency": "New York City Police Department",
                "problem": "Illegal Parking",
                "problem_details": "Blocked Hydrant",
                "additional_details": None,
                "sla_days": "8 hours",
            },
            {
                "agency": "Department of Housing Preservation and Development",
                "problem": "HEAT/HOT WATER",
                "problem_details": "ENTIRE BUILDING",
                "additional_details": None,
                "sla_days": "SLA Not Managed by 311",
            },
        ]
    )
    sla_df.to_parquet(sla_dir / "sla_snapshot_sla_initial_20261204T000000Z_ccc333.parquet", index=False)

    sr_glob = (tmp_path / "raw" / "service_requests" / "year=*" / "month=*" / "snapshot_*.parquet").as_posix()
    sla_glob = (tmp_path / "raw" / "sla" / "sla_snapshot_*.parquet").as_posix()
    return sr_glob, sla_glob


def test_staging_deduplication_sla_mapping_and_quality_checks(
    repo_root: Path,
    temp_db_path: Path,
    tmp_path: Path,
) -> None:
    sr_glob, sla_glob = _write_synthetic_raw_snapshots(tmp_path)
    db_manager = DuckDBManager(temp_db_path)

    counts = run_staging_sql(
        db_manager=db_manager,
        sql_dir=repo_root / "sql",
        sr_parquet_glob=sr_glob,
        sla_parquet_glob=sla_glob,
        export_staging_dir=tmp_path / "staging_export",
    )
    assert counts["stg_service_requests"] == 4
    assert counts["stg_sla_rules"] == 2
    assert counts["stg_service_requests_enriched"] == 4

    with db_manager.connect(read_only=True) as conn:
        rows = conn.execute(
            """
            SELECT
                request_id,
                is_closed,
                resolution_hours,
                has_negative_duration,
                borough,
                sla_mapping_status,
                official_sla_hours,
                sla_met,
                problem,
                problem_detail
            FROM staging.stg_service_requests_enriched
            ORDER BY request_id
            """
        ).fetchall()

    # 101: latest snapshot won (Closed, 4h resolution <= 8h SLA -> sla_met=True)
    assert rows[0][0] == "101"
    assert rows[0][1] is True
    assert rows[0][2] == 4.0
    assert rows[0][3] is False
    assert rows[0][5] == "MAPPED"
    assert rows[0][6] == 8.0
    assert rows[0][7] is True

    # 102 & 104: HEAT/HOT WATER and Heat/Hot Water collapsed to canonical "Heat/Hot Water"
    assert rows[1][0] == "102"
    assert rows[1][2] is None
    assert rows[1][3] is True
    assert rows[1][5] == "NOT_MANAGED"
    assert rows[1][7] is None
    assert rows[1][8] == "Heat/Hot Water"
    assert rows[1][9] == "Entire Building"
    assert rows[3][8] == "Heat/Hot Water"
    assert rows[3][9] == "Entire Building"

    # 103: invalid borough normalized to UNSPECIFIED; SLA UNMAPPED
    assert rows[2][0] == "103"
    assert rows[2][4] == "UNSPECIFIED"
    assert rows[2][5] == "UNMAPPED"

    report = run_data_quality_checks(
        db_manager=db_manager,
        report_output_path=tmp_path / "dq_report.json",
    )
    assert report["overall_status"] == "PASS"
    assert report["summary"]["failed"] == 0
    assert report["summary"]["warnings"] == 1  # 1 negative duration row flagged
    assert (tmp_path / "dq_report.json").exists()

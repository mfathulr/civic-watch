"""Unit tests for Phase 09 curated dashboard JSON and CSV exporter."""

from __future__ import annotations

import json
from pathlib import Path

from da03.quality.checks import run_staging_sql
from da03.reporting.dashboard_exporter import export_dashboard_bundle
from da03.storage.duckdb_manager import DuckDBManager
from da03.transformation.mart_builder import build_analytical_marts
from da03.transformation.warehouse_builder import build_analytical_warehouse


def test_export_dashboard_bundle_writes_valid_json_and_csvs(
    repo_root: Path,
    temp_db_path: Path,
    tmp_path: Path,
    lifecycle_parquet_globs: tuple[str, str],
) -> None:
    sr_glob, sla_glob = lifecycle_parquet_globs
    db_manager = DuckDBManager(temp_db_path)

    run_staging_sql(
        db_manager=db_manager,
        sql_dir=repo_root / "sql",
        sr_parquet_glob=sr_glob,
        sla_parquet_glob=sla_glob,
    )
    build_analytical_warehouse(db_manager=db_manager, sql_dir=repo_root / "sql")
    build_analytical_marts(db_manager=db_manager, sql_dir=repo_root / "sql")

    with db_manager.connect(read_only=False) as conn:
        for sql_name in ("01_statistical_cohort_extract.sql", "02_geographic_hotspot_and_recurrence.sql"):
            conn.execute((repo_root / "sql" / "06_analytics" / sql_name).read_text(encoding="utf-8"))

    json_path = tmp_path / "web" / "public" / "data" / "dashboard_data.json"
    csv_dir = tmp_path / "exports"
    bundle = export_dashboard_bundle(
        db_manager=db_manager,
        json_output_path=json_path,
        csv_export_dir=csv_dir,
    )

    assert json_path.exists()
    loaded = json.loads(json_path.read_text(encoding="utf-8"))
    assert loaded["executive_kpis"]["total_requests"] == 3
    assert len(loaded["agency_performance"]) == 1
    assert (csv_dir / "agency_performance.csv").exists()
    assert bundle["executive_kpis"]["open_backlog"] == 1

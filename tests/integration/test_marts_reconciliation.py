"""Integration tests for Phase 05 analytical marts and aggregate reconciliation."""

from __future__ import annotations

from pathlib import Path

from da03.quality.checks import run_staging_sql
from da03.storage.duckdb_manager import DuckDBManager
from da03.transformation.mart_builder import build_analytical_marts
from da03.transformation.warehouse_builder import build_analytical_warehouse


def test_analytical_marts_build_reconcile_and_separate_sla_metrics(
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

    export_dir = tmp_path / "processed_marts"
    result = build_analytical_marts(
        db_manager=db_manager,
        sql_dir=repo_root / "sql",
        export_processed_dir=export_dir,
    )

    assert result["all_reconciled"] is True
    assert len(result["reconciliation"]) == 6
    assert all(r["row_diff"] == 0 for r in result["reconciliation"])
    assert (export_dir / "mart_agency_performance.parquet").exists()
    assert (export_dir / "mart_sla_performance.parquet").exists()

    # Verify closed SLA compliance (A1 breached 8h SLA, C1 met 8h SLA -> 50.0%)
    # and open overdue rate (B1 created Dec 2 10:00, cutoff Dec 3 11:00 -> 25h > 8h -> 100.0%)
    with db_manager.connect(read_only=True) as conn:
        row = conn.execute(
            """
            SELECT
                total_requests,
                sla_coverage_pct,
                eligible_closed_requests,
                closed_sla_compliance_pct,
                eligible_open_requests,
                overdue_open_requests,
                open_overdue_rate_pct
            FROM marts.mart_sla_performance
            """
        ).fetchone()

    assert row == (3, 100.0, 2, 50.0, 1, 1, 100.0)

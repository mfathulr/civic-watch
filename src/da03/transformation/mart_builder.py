"""Analytical mart builder and aggregate reconciliation runner for Phase 05."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from da03.storage.duckdb_manager import DuckDBManager

logger = logging.getLogger(__name__)

MART_TABLES: tuple[str, ...] = (
    "marts.mart_demand_daily",
    "marts.mart_demand_problem_pareto",
    "marts.mart_agency_performance",
    "marts.mart_backlog_daily_trend",
    "marts.mart_backlog_current_aging",
    "marts.mart_sla_performance",
    "marts.mart_geographic_summary",
)


def build_analytical_marts(
    db_manager: DuckDBManager,
    sql_dir: Path,
    export_processed_dir: Path | None = None,
) -> dict[str, Any]:
    """Execute Phase 05 mart SQL scripts, reconcile aggregates, and optionally export Parquet."""
    db_manager.initialize()
    marts_sql_dir = sql_dir / "05_marts"
    validation_sql = sql_dir / "07_validation" / "01_reconcile_marts.sql"

    with db_manager.connect(read_only=False) as conn:
        for sql_file in sorted(marts_sql_dir.glob("*.sql")):
            conn.execute(sql_file.read_text(encoding="utf-8"))
            logger.info("Executed mart SQL: %s", sql_file.name)

        conn.execute(validation_sql.read_text(encoding="utf-8"))
        logger.info("Executed reconciliation SQL: %s", validation_sql.name)

        counts = {
            tbl: int(conn.execute(f"SELECT COUNT(*) FROM {tbl}").fetchone()[0])
            for tbl in MART_TABLES
        }

        reconciliation_rows = conn.execute(
            """
            SELECT mart_name, mart_total, expected_total, row_diff
            FROM validation.mart_reconciliation
            ORDER BY mart_name
            """
        ).fetchall()

        if export_processed_dir is not None:
            export_processed_dir.mkdir(parents=True, exist_ok=True)
            for tbl in MART_TABLES:
                short_name = tbl.split(".")[1]
                out_file = (export_processed_dir / f"{short_name}.parquet").as_posix()
                conn.execute(f"COPY {tbl} TO '{out_file}' (FORMAT PARQUET)")
            logger.info("Exported %d analytical marts to %s", len(MART_TABLES), export_processed_dir)

    reconciliation = [
        {
            "mart_name": str(r[0]),
            "mart_total": int(r[1]),
            "expected_total": int(r[2]),
            "row_diff": int(r[3]),
        }
        for r in reconciliation_rows
    ]
    all_reconciled = all(item["row_diff"] == 0 for item in reconciliation)

    return {
        "counts": counts,
        "reconciliation": reconciliation,
        "all_reconciled": all_reconciled,
    }

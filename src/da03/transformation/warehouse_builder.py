"""Analytical database builder for Phase 04 dimensions, facts, and referential integrity checks."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from da03.storage.duckdb_manager import DuckDBManager

logger = logging.getLogger(__name__)


def _execute_sql_folder(conn: Any, folder: Path) -> list[str]:
    """Execute all .sql files in a folder in sorted order."""
    executed: list[str] = []
    for sql_file in sorted(folder.glob("*.sql")):
        conn.execute(sql_file.read_text(encoding="utf-8"))
        executed.append(sql_file.name)
        logger.info("Executed warehouse SQL: %s/%s", folder.name, sql_file.name)
    return executed


def build_analytical_warehouse(
    db_manager: DuckDBManager,
    sql_dir: Path,
) -> dict[str, int]:
    """Build all dimension and fact tables in DuckDB from validated staging tables."""
    db_manager.initialize()
    with db_manager.connect(read_only=False) as conn:
        _execute_sql_folder(conn, sql_dir / "03_dimensions")
        _execute_sql_folder(conn, sql_dir / "04_facts")

        tables = [
            "dimensions.dim_date",
            "dimensions.dim_agency",
            "dimensions.dim_problem",
            "dimensions.dim_geography",
            "dimensions.dim_sla",
            "facts.fact_service_request",
            "facts.fact_daily_agency_demand",
            "facts.fact_daily_agency_backlog",
            "facts.fact_daily_problem_demand",
            "facts.fact_geographic_service",
        ]
        counts = {tbl: int(conn.execute(f"SELECT COUNT(*) FROM {tbl}").fetchone()[0]) for tbl in tables}
    return counts


def validate_warehouse_integrity(db_manager: DuckDBManager) -> dict[str, Any]:
    """Verify foreign-key referential integrity and aggregate reconciliation across the star schema."""
    checks: dict[str, int] = {}
    with db_manager.connect(read_only=True) as conn:
        checks["orphan_created_date_key"] = int(
            conn.execute(
                """
                SELECT COUNT(*)
                FROM facts.fact_service_request f
                LEFT JOIN dimensions.dim_date d ON f.created_date_key = d.date_key
                WHERE d.date_key IS NULL
                """
            ).fetchone()[0]
        )
        checks["orphan_agency_key"] = int(
            conn.execute(
                """
                SELECT COUNT(*)
                FROM facts.fact_service_request f
                LEFT JOIN dimensions.dim_agency a ON f.agency_key = a.agency_key
                WHERE a.agency_key IS NULL
                """
            ).fetchone()[0]
        )
        checks["orphan_problem_key"] = int(
            conn.execute(
                """
                SELECT COUNT(*)
                FROM facts.fact_service_request f
                LEFT JOIN dimensions.dim_problem p ON f.problem_key = p.problem_key
                WHERE p.problem_key IS NULL
                """
            ).fetchone()[0]
        )
        checks["orphan_geography_key"] = int(
            conn.execute(
                """
                SELECT COUNT(*)
                FROM facts.fact_service_request f
                LEFT JOIN dimensions.dim_geography g ON f.geography_key = g.geography_key
                WHERE g.geography_key IS NULL
                """
            ).fetchone()[0]
        )
        checks["orphan_sla_key"] = int(
            conn.execute(
                """
                SELECT COUNT(*)
                FROM facts.fact_service_request f
                LEFT JOIN dimensions.dim_sla s ON f.sla_key = s.sla_key
                WHERE s.sla_key IS NULL
                """
            ).fetchone()[0]
        )

        stg_count = int(
            conn.execute("SELECT COUNT(*) FROM staging.stg_service_requests_enriched").fetchone()[0]
        )
        fact_count = int(conn.execute("SELECT COUNT(*) FROM facts.fact_service_request").fetchone()[0])
        agency_demand_sum = int(
            conn.execute("SELECT COALESCE(SUM(new_requests), 0) FROM facts.fact_daily_agency_demand").fetchone()[0]
        )
        problem_demand_sum = int(
            conn.execute("SELECT COALESCE(SUM(new_requests), 0) FROM facts.fact_daily_problem_demand").fetchone()[0]
        )
        geo_demand_sum = int(
            conn.execute("SELECT COALESCE(SUM(total_requests), 0) FROM facts.fact_geographic_service").fetchone()[0]
        )

        checks["diff_stg_vs_fact"] = abs(stg_count - fact_count)
        checks["diff_fact_vs_daily_agency_demand"] = abs(fact_count - agency_demand_sum)
        checks["diff_fact_vs_daily_problem_demand"] = abs(fact_count - problem_demand_sum)
        checks["diff_fact_vs_geographic_service"] = abs(fact_count - geo_demand_sum)

    all_passed = all(val == 0 for val in checks.values())
    return {"all_passed": all_passed, "checks": checks}

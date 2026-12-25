"""CLI entrypoint for Phase 03: Build staging tables and run automated data quality checks."""

from __future__ import annotations

import logging
import sys

from src.config.logging_config import configure_logging
from src.config.settings import ProjectSettings
from src.quality.checks import run_data_quality_checks, run_staging_sql
from src.storage.duckdb_manager import DuckDBManager

logger = logging.getLogger(__name__)


def main() -> None:
    settings = ProjectSettings.from_files()
    configure_logging(settings.log_level)

    db_manager = DuckDBManager(settings.resolved_db_path, schemas=settings.database.schemas)
    counts = run_staging_sql(
        db_manager=db_manager,
        sql_dir=settings.resolve_path(settings.paths.sql_dir),
        export_staging_dir=settings.resolve_path(settings.paths.staging_dir),
    )
    logger.info("Staging row counts: %s", counts)

    report_path = settings.resolve_path(settings.paths.outputs_dir) / "tables" / "data_quality_report.json"
    report = run_data_quality_checks(db_manager=db_manager, report_output_path=report_path)

    logger.info(
        "Data Quality Overall=%s | Passed=%d | Warnings=%d | Failed=%d",
        report["overall_status"],
        report["summary"]["passed"],
        report["summary"]["warnings"],
        report["summary"]["failed"],
    )
    for chk in report["checks"]:
        logger.info("[%s] %s: %s", chk["status"], chk["check_name"], chk["details"])

    if report["overall_status"] == "FAIL":
        sys.exit(1)


if __name__ == "__main__":
    main()

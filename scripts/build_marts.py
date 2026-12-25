"""CLI entrypoint for Phase 05: Build and reconcile analytical marts in DuckDB."""

from __future__ import annotations

import logging
import sys

from da03.config.logging_config import configure_logging
from da03.config.settings import ProjectSettings
from da03.storage.duckdb_manager import DuckDBManager
from da03.transformation.mart_builder import build_analytical_marts

logger = logging.getLogger(__name__)


def main() -> None:
    settings = ProjectSettings.from_files()
    configure_logging(settings.log_level)

    db_manager = DuckDBManager(settings.resolved_db_path, schemas=settings.database.schemas)
    result = build_analytical_marts(
        db_manager=db_manager,
        sql_dir=settings.resolve_path(settings.paths.sql_dir),
        export_processed_dir=settings.resolve_path(settings.paths.processed_dir),
    )

    for tbl, cnt in result["counts"].items():
        logger.info("Built %-36s : %d rows", tbl, cnt)

    for rec in result["reconciliation"]:
        status = "PASS" if rec["row_diff"] == 0 else "FAIL"
        logger.info(
            "[%s] %-28s mart=%d expected=%d diff=%d",
            status,
            rec["mart_name"],
            rec["mart_total"],
            rec["expected_total"],
            rec["row_diff"],
        )

    if not result["all_reconciled"]:
        logger.error("Mart aggregate reconciliation failed.")
        sys.exit(1)

    logger.info("Phase 05 analytical marts build & reconciliation PASSED.")


if __name__ == "__main__":
    main()

"""CLI entrypoint for Phase 04: Build DuckDB analytical dimensions, facts, and validate integrity."""

from __future__ import annotations

import logging
import sys

from da03.config.logging_config import configure_logging
from da03.config.settings import ProjectSettings
from da03.storage.duckdb_manager import DuckDBManager
from da03.transformation.warehouse_builder import (
    build_analytical_warehouse,
    validate_warehouse_integrity,
)

logger = logging.getLogger(__name__)


def main() -> None:
    settings = ProjectSettings.from_files()
    configure_logging(settings.log_level)

    db_manager = DuckDBManager(settings.resolved_db_path, schemas=settings.database.schemas)
    counts = build_analytical_warehouse(
        db_manager=db_manager,
        sql_dir=settings.resolve_path(settings.paths.sql_dir),
    )
    for table_name, row_count in counts.items():
        logger.info("Built %-36s : %d rows", table_name, row_count)

    integrity = validate_warehouse_integrity(db_manager=db_manager)
    for check_name, diff_val in integrity["checks"].items():
        status = "PASS" if diff_val == 0 else "FAIL"
        logger.info("[%s] %s = %d", status, check_name, diff_val)

    if not integrity["all_passed"]:
        logger.error("Warehouse referential integrity / reconciliation failed.")
        sys.exit(1)

    logger.info("Phase 04 analytical warehouse build & reconciliation PASSED.")


if __name__ == "__main__":
    main()

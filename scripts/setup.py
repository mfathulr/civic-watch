"""Initialize local Civic Watch working directories and DuckDB analytical database."""

from __future__ import annotations

import logging
from pathlib import Path

from src.config.logging_config import configure_logging
from src.config.settings import ProjectSettings
from src.storage.duckdb_manager import DuckDBManager

logger = logging.getLogger(__name__)


def ensure_local_directories(settings: ProjectSettings) -> list[Path]:
    """Create local gitignored data and output directories if missing."""
    target_dirs = [
        settings.resolve_path(settings.paths.raw_dir) / "service_requests",
        settings.resolve_path(settings.paths.raw_dir) / "sla",
        settings.resolve_path(settings.paths.staging_dir),
        settings.resolve_path(settings.paths.processed_dir),
        settings.resolve_path(settings.paths.exports_dir),
        settings.resolve_path(settings.paths.outputs_dir) / "figures",
        settings.resolve_path(settings.paths.outputs_dir) / "tables",
        settings.resolve_path(settings.paths.outputs_dir) / "presentations",
    ]
    for directory in target_dirs:
        directory.mkdir(parents=True, exist_ok=True)
    return target_dirs


def run_setup(settings: ProjectSettings | None = None) -> Path:
    """Run Phase 00 local environment setup and DuckDB initialization."""
    cfg = settings if settings is not None else ProjectSettings.from_files()
    configure_logging(cfg.log_level)

    created_dirs = ensure_local_directories(cfg)
    logger.info("Verified %d local working directories.", len(created_dirs))

    db_manager = DuckDBManager(cfg.resolved_db_path, schemas=cfg.database.schemas)
    db_manager.initialize()
    logger.info("Civic Watch local setup completed successfully.")
    return cfg.resolved_db_path


if __name__ == "__main__":
    run_setup()

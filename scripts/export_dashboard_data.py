"""CLI entrypoint for Phase 09: Export curated JSON bundle for the React web dashboard."""

from __future__ import annotations

import logging

from da03.config.logging_config import configure_logging
from da03.config.settings import ProjectSettings
from da03.reporting.dashboard_exporter import export_dashboard_bundle
from da03.storage.duckdb_manager import DuckDBManager

logger = logging.getLogger(__name__)


def main() -> None:
    settings = ProjectSettings.from_files()
    configure_logging(settings.log_level)

    db_manager = DuckDBManager(settings.resolved_db_path, schemas=settings.database.schemas)
    json_out = settings.project_root / "dashboards" / "web" / "public" / "data" / "dashboard_data.json"
    csv_dir = settings.resolve_path(settings.paths.exports_dir)

    bundle = export_dashboard_bundle(
        db_manager=db_manager,
        json_output_path=json_out,
        csv_export_dir=csv_dir,
    )
    logger.info(
        "Exported dashboard_data.json (agencies=%d, hotspots=%d, forecast_days=%d)",
        len(bundle["agency_performance"]),
        len(bundle["zip_hotspots"]),
        len(bundle["forecast_90d"]),
    )


if __name__ == "__main__":
    main()

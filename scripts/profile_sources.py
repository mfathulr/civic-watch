"""Profile live NYC 311 and Official SLA API schemas with bounded sampling."""

from __future__ import annotations

import json
import logging
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from src.config.logging_config import configure_logging
from src.config.settings import ProjectSettings, load_yaml_config
from src.ingestion.source_profiler import SocrataSourceProfiler, validate_configured_fields

logger = logging.getLogger(__name__)


def run_source_profiling(
    sample_limit: int = 5000,
    settings: ProjectSettings | None = None,
) -> dict[str, Any]:
    """Discover schemas, check row counts/date bounds, and save bounded Parquet samples."""
    cfg = settings if settings is not None else ProjectSettings.from_files()
    configure_logging(cfg.log_level)

    sources_cfg = load_yaml_config("data_sources.yaml", config_dir=cfg.project_root / "config")
    sr_cfg = sources_cfg["sources"]["nyc_311_service_requests"]
    sla_cfg = sources_cfg["sources"]["nyc_311_sla"]

    profiler = SocrataSourceProfiler(app_token=cfg.nyc_open_data_app_token)

    logger.info("Profiling primary source: %s", sr_cfg["dataset_id"])
    sr_meta = profiler.fetch_view_metadata(sr_cfg["dataset_id"])
    sr_fields = list(sr_cfg["field_mapping"].keys())
    sr_schema_check = validate_configured_fields(
        sr_cfg["dataset_id"], sr_fields, sr_meta["columns"]
    )
    sr_count = profiler.fetch_row_count(sr_cfg["endpoint"])
    sr_bounds = profiler.fetch_date_bounds(sr_cfg["endpoint"], "created_date")

    sr_select = [f for f in sr_fields if f not in sr_schema_check.missing_fields]
    sr_sample_df = profiler.fetch_sample(
        endpoint=sr_cfg["endpoint"],
        select_fields=sr_select,
        limit=sample_limit,
        order_by="created_date DESC",
    )
    sr_sample_path = cfg.resolve_path(cfg.paths.raw_dir) / "service_requests" / "sample_profile.parquet"
    profiler.save_parquet(sr_sample_df, sr_sample_path)
    logger.info("Saved %d NYC 311 sample rows to %s", len(sr_sample_df), sr_sample_path)

    logger.info("Profiling secondary source: %s", sla_cfg["dataset_id"])
    sla_meta = profiler.fetch_view_metadata(sla_cfg["dataset_id"])
    sla_fields = list(sla_cfg["field_mapping"].keys())
    sla_schema_check = validate_configured_fields(
        sla_cfg["dataset_id"], sla_fields, sla_meta["columns"]
    )
    sla_count = profiler.fetch_row_count(sla_cfg["endpoint"])

    sla_select = [f for f in sla_fields if f not in sla_schema_check.missing_fields]
    sla_sample_df = profiler.fetch_sample(
        endpoint=sla_cfg["endpoint"],
        select_fields=sla_select,
        limit=10000,
    )
    sla_sample_path = cfg.resolve_path(cfg.paths.raw_dir) / "sla" / "sample_sla_profile.parquet"
    profiler.save_parquet(sla_sample_df, sla_sample_path)
    logger.info("Saved %d SLA rows to %s", len(sla_sample_df), sla_sample_path)

    summary: dict[str, Any] = {
        "profiled_at_utc": datetime.now(tz=UTC).isoformat(),
        "nyc_311_service_requests": {
            "dataset_id": sr_cfg["dataset_id"],
            "name": sr_meta["name"],
            "rows_updated_at": sr_meta["rows_updated_at"],
            "total_row_count": sr_count,
            "created_date_bounds": sr_bounds,
            "column_count": sr_meta["column_count"],
            "schema_valid": sr_schema_check.is_valid,
            "missing_configured_fields": sr_schema_check.missing_fields,
            "sample_row_count": len(sr_sample_df),
            "sample_path": str(sr_sample_path),
            "columns": sr_meta["columns"],
        },
        "nyc_311_sla": {
            "dataset_id": sla_cfg["dataset_id"],
            "name": sla_meta["name"],
            "rows_updated_at": sla_meta["rows_updated_at"],
            "total_row_count": sla_count,
            "column_count": sla_meta["column_count"],
            "schema_valid": sla_schema_check.is_valid,
            "missing_configured_fields": sla_schema_check.missing_fields,
            "sample_row_count": len(sla_sample_df),
            "sample_path": str(sla_sample_path),
            "columns": sla_meta["columns"],
        },
    }

    summary_path: Path = cfg.resolve_path(cfg.paths.outputs_dir) / "tables" / "source_profile_summary.json"
    summary_path.parent.mkdir(parents=True, exist_ok=True)
    summary_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    logger.info("Saved source profile summary to %s", summary_path)
    return summary


if __name__ == "__main__":
    run_source_profiling()

"""Single-command end-to-end refresh orchestrator for Civic Watch (DA03).

Runs the full analytical pipeline from live NYC Open Data APIs to the static
web dashboard payload:
  1. Ensure local directories and DuckDB schemas exist.
  2. Ingest NYC 311 Service Requests and Official SLA Parquet snapshots.
  3. Build staging tables and enforce automated data quality gates.
  4. Build dimensional warehouse and validate referential integrity.
  5. Build analytical marts and verify 1:1 aggregate reconciliation.
  6. Execute analytics SQL views/tables (sql/06_analytics/*.sql).
  7. Refresh 24-month citywide daily series, 4-fold backtest, and 90-day forecast.
  8. Export curated JSON bundle to dashboards/web/public/data/dashboard_data.json.
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from datetime import UTC, date, datetime, timedelta
from typing import Literal

from da03.config.logging_config import configure_logging
from da03.config.settings import ProjectSettings, load_yaml_config
from da03.forecasting.models import generate_forecast_with_intervals, rolling_origin_backtest
from da03.forecasting.series_extractor import (
    fetch_citywide_daily_demand_series,
    persist_daily_series_to_duckdb,
)
from da03.ingestion.pipeline import IngestionPipeline
from da03.quality.checks import run_data_quality_checks, run_staging_sql
from da03.reporting.dashboard_exporter import export_dashboard_bundle
from da03.storage.duckdb_manager import DuckDBManager
from da03.transformation.mart_builder import build_analytical_marts
from da03.transformation.warehouse_builder import (
    build_analytical_warehouse,
    validate_warehouse_integrity,
)

logger = logging.getLogger(__name__)


def ensure_directories(settings: ProjectSettings) -> None:
    """Create local gitignored data, database, and output directories if missing."""
    dirs = [
        settings.resolve_path(settings.paths.raw_dir) / "service_requests",
        settings.resolve_path(settings.paths.raw_dir) / "sla",
        settings.resolve_path(settings.paths.staging_dir),
        settings.resolve_path(settings.paths.processed_dir),
        settings.resolve_path(settings.paths.exports_dir),
        settings.resolve_path(settings.paths.outputs_dir) / "figures",
        settings.resolve_path(settings.paths.outputs_dir) / "tables",
        settings.resolve_path(settings.paths.outputs_dir) / "presentations",
        settings.resolved_db_path.parent,
    ]
    for directory in dirs:
        directory.mkdir(parents=True, exist_ok=True)


def run_analytics_sql(db_manager: DuckDBManager, settings: ProjectSettings) -> int:
    """Execute analytics SQL files under sql/06_analytics in deterministic order."""
    analytics_dir = settings.resolve_path(settings.paths.sql_dir) / "06_analytics"
    if not analytics_dir.exists():
        return 0
    sql_files = sorted(analytics_dir.glob("*.sql"))
    with db_manager.connect(read_only=False) as conn:
        for sql_file in sql_files:
            conn.execute(sql_file.read_text(encoding="utf-8"))
            logger.info("Executed analytics SQL: %s", sql_file.name)
    return len(sql_files)


def run_forecasting_step(db_manager: DuckDBManager, settings: ProjectSettings) -> None:
    """Refresh 24-month daily series, 4-fold backtest, and 90-day forecast marts."""
    sources_cfg = load_yaml_config("data_sources.yaml", config_dir=settings.project_root / "config")
    sr_endpoint = str(sources_cfg["sources"]["nyc_311_service_requests"]["endpoint"])
    processed_dir = settings.resolve_path(settings.paths.processed_dir)
    outputs_dir = settings.resolve_path(settings.paths.outputs_dir) / "tables"
    outputs_dir.mkdir(parents=True, exist_ok=True)

    series_df = fetch_citywide_daily_demand_series(
        endpoint=sr_endpoint,
        months=24,
        app_token=settings.nyc_open_data_app_token,
    )
    persist_daily_series_to_duckdb(
        series_df,
        db_manager=db_manager,
        parquet_path=processed_dir / "citywide_daily_demand_24m.parquet",
    )

    summary_df, fold_preds_df = rolling_origin_backtest(
        series_df=series_df,
        horizon=30,
        n_splits=4,
        step_days=30,
    )
    best_model = str(summary_df.loc[0, "model"])
    logger.info("Forecast backtest best model by WAPE: %s", best_model)

    forecast_df = generate_forecast_with_intervals(
        series_df=series_df,
        model_name=best_model,
        backtest_preds_df=fold_preds_df,
        horizon_days=90,
    )
    forecast_df.to_parquet(processed_dir / "mart_demand_forecast.parquet", index=False)

    with db_manager.connect(read_only=False) as conn:
        conn.register("_tmp_forecast", forecast_df)
        conn.execute("CREATE OR REPLACE TABLE marts.mart_demand_forecast AS SELECT * FROM _tmp_forecast")
        conn.unregister("_tmp_forecast")

        conn.register("_tmp_bt_summary", summary_df)
        conn.execute(
            "CREATE OR REPLACE TABLE marts.mart_forecast_backtest_summary AS SELECT * FROM _tmp_bt_summary"
        )
        conn.unregister("_tmp_bt_summary")

    horizon_totals = (
        forecast_df.groupby("horizon_band", as_index=False)
        .agg(
            days=("horizon_day", "count"),
            projected_total=("point_forecast", "sum"),
            pi95_lower_total=("pi95_lower", "sum"),
            pi95_upper_total=("pi95_upper", "sum"),
        )
        .to_dict(orient="records")
    )
    report_json = {
        "series_start": str(series_df["request_date"].min().date()),
        "series_end": str(series_df["request_date"].max().date()),
        "series_days": len(series_df),
        "best_model": best_model,
        "backtest_summary": summary_df.to_dict(orient="records"),
        "horizon_totals": horizon_totals,
    }
    (outputs_dir / "forecasting_summary.json").write_text(
        json.dumps(report_json, indent=2), encoding="utf-8"
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run end-to-end Civic Watch refresh from NYC 311 APIs to dashboard_data.json."
    )
    parser.add_argument(
        "--days",
        type=int,
        default=14,
        help="Rolling lookback window in days for initial ingestion (default: 14).",
    )
    parser.add_argument(
        "--mode",
        choices=["initial", "incremental"],
        default="initial",
        help="Ingestion mode (default: initial).",
    )
    parser.add_argument(
        "--start-date",
        default=None,
        help="Optional inclusive start date YYYY-MM-DD (overrides --days).",
    )
    parser.add_argument(
        "--end-date",
        default=None,
        help="Optional exclusive end date YYYY-MM-DD (defaults to today UTC).",
    )
    parser.add_argument(
        "--skip-ingest",
        action="store_true",
        help="Skip API ingestion and rebuild from existing local raw Parquet snapshots.",
    )
    parser.add_argument(
        "--skip-forecast",
        action="store_true",
        help="Skip 24-month daily series API fetch and forecast rebuild.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    settings = ProjectSettings.from_files()
    configure_logging(settings.log_level)

    logger.info("=== Step 1/8: Ensuring local directories and DuckDB schemas ===")
    ensure_directories(settings)
    db_manager = DuckDBManager(settings.resolved_db_path, schemas=settings.database.schemas)
    db_manager.initialize()

    if not args.skip_ingest:
        logger.info("=== Step 2/8: Ingesting NYC 311 and Official SLA snapshots ===")
        mode: Literal["initial", "incremental"] = args.mode
        end_date = args.end_date or datetime.now(UTC).date().isoformat()
        start_date = args.start_date
        if mode == "initial" and start_date is None:
            start_date = (date.fromisoformat(end_date) - timedelta(days=args.days)).isoformat()

        pipeline = IngestionPipeline(settings=settings)
        pipeline.ingest_sla(mode=mode)
        pipeline.ingest_service_requests(
            mode=mode,
            start_date=start_date,
            end_date=end_date,
        )
    else:
        logger.info("=== Step 2/8: Skipped API ingestion (--skip-ingest) ===")

    logger.info("=== Step 3/8: Running staging SQL and data quality gates ===")
    sql_dir = settings.resolve_path(settings.paths.sql_dir)
    run_staging_sql(
        db_manager=db_manager,
        sql_dir=sql_dir,
        export_staging_dir=settings.resolve_path(settings.paths.staging_dir),
    )
    dq_report = run_data_quality_checks(
        db_manager=db_manager,
        report_output_path=settings.resolve_path(settings.paths.outputs_dir)
        / "tables"
        / "data_quality_report.json",
    )
    logger.info(
        "Data Quality Overall=%s | Passed=%d | Warnings=%d | Failed=%d",
        dq_report["overall_status"],
        dq_report["summary"]["passed"],
        dq_report["summary"]["warnings"],
        dq_report["summary"]["failed"],
    )
    if dq_report["overall_status"] == "FAIL":
        logger.error("Aborting refresh: data quality gate failed.")
        sys.exit(1)

    logger.info("=== Step 4/8: Building dimensional warehouse and integrity checks ===")
    build_analytical_warehouse(db_manager=db_manager, sql_dir=sql_dir)
    integrity = validate_warehouse_integrity(db_manager=db_manager)
    if not integrity["all_passed"]:
        logger.error("Aborting refresh: warehouse referential integrity failed: %s", integrity["checks"])
        sys.exit(1)

    logger.info("=== Step 5/8: Building analytical marts and 1:1 reconciliation ===")
    mart_result = build_analytical_marts(
        db_manager=db_manager,
        sql_dir=sql_dir,
        export_processed_dir=settings.resolve_path(settings.paths.processed_dir),
    )
    if not mart_result["all_reconciled"]:
        logger.error("Aborting refresh: mart aggregate reconciliation failed.")
        sys.exit(1)

    logger.info("=== Step 6/8: Executing analytics SQL scripts ===")
    run_analytics_sql(db_manager=db_manager, settings=settings)

    if not args.skip_forecast:
        logger.info("=== Step 7/8: Refreshing 24-month daily series and 90-day forecast ===")
        run_forecasting_step(db_manager=db_manager, settings=settings)
    else:
        logger.info("=== Step 7/8: Skipped forecasting (--skip-forecast) ===")

    logger.info("=== Step 8/8: Exporting curated web dashboard bundle ===")
    json_out = settings.project_root / "dashboards" / "web" / "public" / "data" / "dashboard_data.json"
    bundle = export_dashboard_bundle(
        db_manager=db_manager,
        json_output_path=json_out,
        csv_export_dir=settings.resolve_path(settings.paths.exports_dir),
    )
    logger.info(
        "Refresh complete: total_requests=%s, agencies=%d, hotspots=%d, forecast_days=%d",
        bundle.get("executive_kpis", {}).get("total_requests"),
        len(bundle["agency_performance"]),
        len(bundle["zip_hotspots"]),
        len(bundle["forecast_90d"]),
    )


if __name__ == "__main__":
    main()

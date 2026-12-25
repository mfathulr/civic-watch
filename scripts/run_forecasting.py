"""CLI entrypoint for Phase 08: Fetch 24-month NYC 311 daily series, run backtest, and save 90d forecast."""

from __future__ import annotations

import json
import logging

from da03.config.logging_config import configure_logging
from da03.config.settings import ProjectSettings, load_yaml_config
from da03.forecasting.models import generate_forecast_with_intervals, rolling_origin_backtest
from da03.forecasting.series_extractor import (
    fetch_citywide_daily_demand_series,
    persist_daily_series_to_duckdb,
)
from da03.storage.duckdb_manager import DuckDBManager

logger = logging.getLogger(__name__)


def main() -> None:
    settings = ProjectSettings.from_files()
    configure_logging(settings.log_level)

    sources_cfg = load_yaml_config("data_sources.yaml", config_dir=settings.project_root / "config")
    sr_endpoint = str(sources_cfg["sources"]["nyc_311_service_requests"]["endpoint"])

    db_manager = DuckDBManager(settings.resolved_db_path, schemas=settings.database.schemas)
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
    logger.info("Backtest summary:\n%s", summary_df.to_string(index=False))
    logger.info("Best model by WAPE: %s", best_model)

    forecast_df = generate_forecast_with_intervals(
        series_df=series_df,
        model_name=best_model,
        backtest_preds_df=fold_preds_df,
        horizon_days=90,
    )
    forecast_df.to_parquet(processed_dir / "mart_demand_forecast.parquet", index=False)

    with db_manager.connect(read_only=False) as conn:
        conn.register("_tmp_forecast", forecast_df)
        conn.execute(
            """
            CREATE OR REPLACE TABLE marts.mart_demand_forecast AS
            SELECT * FROM _tmp_forecast
            """
        )
        conn.unregister("_tmp_forecast")

        conn.register("_tmp_bt_summary", summary_df)
        conn.execute(
            """
            CREATE OR REPLACE TABLE marts.mart_forecast_backtest_summary AS
            SELECT * FROM _tmp_bt_summary
            """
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
        "series_days": int(len(series_df)),
        "best_model": best_model,
        "backtest_summary": summary_df.to_dict(orient="records"),
        "horizon_totals": horizon_totals,
    }
    (outputs_dir / "forecasting_summary.json").write_text(
        json.dumps(report_json, indent=2), encoding="utf-8"
    )
    logger.info("Saved 90-day forecast to marts.mart_demand_forecast and forecasting_summary.json")


if __name__ == "__main__":
    main()

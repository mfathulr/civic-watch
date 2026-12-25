"""Civic Watch workload forecasting and backtesting modules."""

from src.forecasting.models import (
    MODEL_REGISTRY,
    ForecastMetrics,
    compute_forecast_metrics,
    generate_forecast_with_intervals,
    predict_holt_winters,
    predict_moving_average,
    predict_seasonal_naive,
    rolling_origin_backtest,
)
from src.forecasting.series_extractor import (
    fetch_citywide_daily_demand_series,
    persist_daily_series_to_duckdb,
)

__all__ = [
    "MODEL_REGISTRY",
    "ForecastMetrics",
    "compute_forecast_metrics",
    "fetch_citywide_daily_demand_series",
    "generate_forecast_with_intervals",
    "persist_daily_series_to_duckdb",
    "predict_holt_winters",
    "predict_moving_average",
    "predict_seasonal_naive",
    "rolling_origin_backtest",
]

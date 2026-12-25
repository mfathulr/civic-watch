"""Unit tests for Phase 08 forecasting models, metrics, and rolling-origin backtesting."""

from __future__ import annotations

import numpy as np
import pandas as pd

from da03.forecasting.models import (
    compute_forecast_metrics,
    generate_forecast_with_intervals,
    predict_holt_winters,
    predict_moving_average,
    predict_seasonal_naive,
    rolling_origin_backtest,
)


def test_compute_forecast_metrics_mae_rmse_wape() -> None:
    actual = np.array([100.0, 200.0, 300.0])
    pred = np.array([110.0, 190.0, 330.0])
    metrics = compute_forecast_metrics(actual, pred)
    # |err| = [10, 10, 30] -> sum=50, mae=16.67, wape=50/600=8.33%
    assert metrics.mae == 16.67
    assert metrics.wape_pct == 8.33
    assert metrics.rmse > metrics.mae


def test_baseline_and_holt_winters_predictions_shape_and_non_negative() -> None:
    rng = np.random.default_rng(7)
    t = np.arange(180)
    seasonal = 100.0 * np.sin(2 * np.pi * t / 7.0)
    series = 1000.0 + 0.5 * t + seasonal + rng.normal(0, 10, size=len(t))

    sn = predict_seasonal_naive(series, horizon=14, season_length=7)
    ma = predict_moving_average(series, horizon=14, window=14)
    hw = predict_holt_winters(series, horizon=14, seasonal_periods=7)

    assert len(sn) == 14
    assert len(ma) == 14
    assert len(hw) == 14
    assert np.all(hw >= 0.0)


def test_rolling_origin_backtest_and_90d_intervals() -> None:
    rng = np.random.default_rng(123)
    dates = pd.date_range("2025-01-01", periods=220, freq="D")
    t = np.arange(len(dates))
    y = 5000.0 + 300.0 * np.sin(2 * np.pi * t / 7.0) + rng.normal(0, 50, size=len(dates))
    df = pd.DataFrame({"request_date": dates, "total_requests": np.round(y).astype(int)})

    summary_df, preds_df = rolling_origin_backtest(df, horizon=30, n_splits=3, step_days=30)
    assert len(summary_df) == 3
    assert set(summary_df["model"]) == {"seasonal_naive_7d", "moving_average_14d", "holt_winters_add_7d"}
    assert len(preds_df) == 3 * 3 * 30

    best = str(summary_df.loc[0, "model"])
    fc = generate_forecast_with_intervals(df, model_name=best, backtest_preds_df=preds_df, horizon_days=90)
    assert len(fc) == 90
    assert set(fc["horizon_band"]) == {"1-30d", "31-60d", "61-90d"}
    assert (fc["pi95_lower"] <= fc["pi80_lower"]).all()
    assert (fc["pi80_lower"] <= fc["point_forecast"]).all()
    assert (fc["point_forecast"] <= fc["pi80_upper"]).all()
    assert (fc["pi80_upper"] <= fc["pi95_upper"]).all()

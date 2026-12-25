"""Baseline and statistical time-series forecasting with rolling-origin backtesting."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

import numpy as np
import pandas as pd
from statsmodels.tsa.holtwinters import ExponentialSmoothing


@dataclass(frozen=True)
class ForecastMetrics:
    """Standard scale-aware and percentage forecast accuracy metrics."""

    mae: float
    rmse: float
    wape_pct: float


def compute_forecast_metrics(actual: np.ndarray, predicted: np.ndarray) -> ForecastMetrics:
    """Compute MAE, RMSE, and WAPE (avoiding MAPE instability near zero)."""
    y = np.asarray(actual, dtype=float)
    yhat = np.asarray(predicted, dtype=float)
    err = y - yhat
    mae = float(np.mean(np.abs(err)))
    rmse = float(np.sqrt(np.mean(err**2)))
    denom = float(np.sum(np.abs(y)))
    wape = float(100.0 * np.sum(np.abs(err)) / denom) if denom > 0 else 0.0
    return ForecastMetrics(mae=round(mae, 2), rmse=round(rmse, 2), wape_pct=round(wape, 2))


def predict_seasonal_naive(train: np.ndarray, horizon: int, season_length: int = 7) -> np.ndarray:
    """Baseline 1: Weekly seasonal naive forecast repeating the last season_length observations."""
    y = np.asarray(train, dtype=float)
    if len(y) < season_length:
        return np.full(horizon, float(y[-1]), dtype=float)
    pattern = y[-season_length:]
    reps = int(np.ceil(horizon / season_length))
    return np.tile(pattern, reps)[:horizon]


def predict_moving_average(train: np.ndarray, horizon: int, window: int = 14) -> np.ndarray:
    """Baseline 2: Trailing moving average constant forecast."""
    y = np.asarray(train, dtype=float)
    w = min(window, len(y))
    level = float(np.mean(y[-w:]))
    return np.full(horizon, level, dtype=float)


def predict_holt_winters(
    train: np.ndarray,
    horizon: int,
    seasonal_periods: int = 7,
) -> np.ndarray:
    """Holt-Winters additive damped-trend + weekly seasonal exponential smoothing."""
    y = np.asarray(train, dtype=float)
    if len(y) < 2 * seasonal_periods:
        return predict_seasonal_naive(y, horizon=horizon, season_length=seasonal_periods)

    model = ExponentialSmoothing(
        y,
        trend="add",
        damped_trend=True,
        seasonal="add",
        seasonal_periods=seasonal_periods,
        initialization_method="estimated",
    )
    fitted = model.fit(optimized=True)
    preds = np.asarray(fitted.forecast(horizon), dtype=float)
    return np.maximum(0.0, preds)


MODEL_REGISTRY: dict[str, Callable[[np.ndarray, int], np.ndarray]] = {
    "seasonal_naive_7d": lambda train, h: predict_seasonal_naive(train, horizon=h, season_length=7),
    "moving_average_14d": lambda train, h: predict_moving_average(train, horizon=h, window=14),
    "holt_winters_add_7d": lambda train, h: predict_holt_winters(train, horizon=h, seasonal_periods=7),
}


def rolling_origin_backtest(
    series_df: pd.DataFrame,
    horizon: int = 30,
    n_splits: int = 4,
    step_days: int = 30,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Run expanding-window rolling-origin backtesting across all registered models.

    Returns:
        (summary_df, fold_predictions_df)
    """
    df = series_df.sort_values("request_date").reset_index(drop=True)
    y = df["total_requests"].to_numpy(dtype=float)
    dates = pd.to_datetime(df["request_date"]).to_numpy()
    n = len(y)

    required_min = horizon + (n_splits - 1) * step_days + 28
    if n < required_min:
        raise ValueError(
            f"Series too short ({n} rows) for n_splits={n_splits}, horizon={horizon}, step_days={step_days}"
        )

    fold_rows: list[dict[str, object]] = []
    pred_records: list[dict[str, object]] = []

    for split_idx in range(n_splits):
        test_end = n - (n_splits - 1 - split_idx) * step_days
        test_start = test_end - horizon
        train_y = y[:test_start]
        test_y = y[test_start:test_end]
        test_dates = dates[test_start:test_end]

        for model_name, fn in MODEL_REGISTRY.items():
            preds = fn(train_y, horizon)
            metrics = compute_forecast_metrics(test_y, preds)
            fold_rows.append(
                {
                    "fold": split_idx + 1,
                    "train_end_date": pd.Timestamp(dates[test_start - 1]).date().isoformat(),
                    "test_start_date": pd.Timestamp(test_dates[0]).date().isoformat(),
                    "test_end_date": pd.Timestamp(test_dates[-1]).date().isoformat(),
                    "model": model_name,
                    "mae": metrics.mae,
                    "rmse": metrics.rmse,
                    "wape_pct": metrics.wape_pct,
                }
            )
            for dt, actual_val, pred_val in zip(test_dates, test_y, preds, strict=True):
                pred_records.append(
                    {
                        "fold": split_idx + 1,
                        "model": model_name,
                        "request_date": pd.Timestamp(dt).date(),
                        "actual": float(actual_val),
                        "predicted": float(pred_val),
                        "residual": float(actual_val - pred_val),
                    }
                )

    folds_df = pd.DataFrame(fold_rows)
    preds_df = pd.DataFrame(pred_records)
    summary_df = (
        folds_df.groupby("model", as_index=False)
        .agg(
            folds=("fold", "count"),
            mean_mae=("mae", "mean"),
            mean_rmse=("rmse", "mean"),
            mean_wape_pct=("wape_pct", "mean"),
        )
        .sort_values("mean_wape_pct", ascending=True)
        .reset_index(drop=True)
    )
    for col in ("mean_mae", "mean_rmse", "mean_wape_pct"):
        summary_df[col] = summary_df[col].round(2)

    return summary_df, preds_df


def generate_forecast_with_intervals(
    series_df: pd.DataFrame,
    model_name: str,
    backtest_preds_df: pd.DataFrame,
    horizon_days: int = 90,
) -> pd.DataFrame:
    """Generate multi-step forecast (up to 90 days) with empirical 80% and 95% prediction intervals."""
    if model_name not in MODEL_REGISTRY:
        raise ValueError(f"Unknown model_name: {model_name}")

    df = series_df.sort_values("request_date").reset_index(drop=True)
    y = df["total_requests"].to_numpy(dtype=float)
    last_date = pd.Timestamp(df["request_date"].max())

    point_preds = MODEL_REGISTRY[model_name](y, horizon_days)
    model_resids = backtest_preds_df.loc[backtest_preds_df["model"] == model_name, "residual"].to_numpy(dtype=float)
    resid_std = float(np.std(model_resids, ddof=1)) if len(model_resids) > 1 else float(np.std(y[-30:], ddof=1))

    future_dates = pd.date_range(last_date + pd.Timedelta(days=1), periods=horizon_days, freq="D")
    step_idx = np.arange(1, horizon_days + 1, dtype=float)
    # Mild horizon growth factor for uncertainty widening over 30/60/90d
    horizon_scale = np.sqrt(1.0 + (step_idx - 1.0) / 30.0)

    pi80_half = 1.2816 * resid_std * horizon_scale
    pi95_half = 1.9600 * resid_std * horizon_scale

    out = pd.DataFrame(
        {
            "forecast_date": future_dates.date,
            "horizon_day": step_idx.astype(int),
            "horizon_band": np.where(step_idx <= 30, "1-30d", np.where(step_idx <= 60, "31-60d", "61-90d")),
            "model": model_name,
            "point_forecast": np.round(point_preds, 1),
            "pi80_lower": np.round(np.maximum(0.0, point_preds - pi80_half), 1),
            "pi80_upper": np.round(point_preds + pi80_half, 1),
            "pi95_lower": np.round(np.maximum(0.0, point_preds - pi95_half), 1),
            "pi95_upper": np.round(point_preds + pi95_half, 1),
        }
    )
    return out

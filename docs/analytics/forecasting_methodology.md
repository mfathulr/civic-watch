# Forecasting Methodology - Civic Watch

Documentation of the time-series forecasting framework in `src/forecasting/` and `notebooks/09_forecasting.ipynb`.

## 1. Historical Series Source

- Citywide daily request volume extracted via Socrata SODA server-side aggregation (`date_trunc_ymd(created_date)`), covering **720 continuous days** (`2025-01-03` to `2026-12-23`), persisted in `marts.mart_forecast_daily_series`.

## 2. Candidate Models

1. **Seasonal Naive (`seasonal_naive_7d`, Baseline 1):** Repeats the last 7 daily observations to capture weekly periodicity.
2. **Trailing Moving Average (`moving_average_14d`, Baseline 2):** Constant level forecast equal to the 14-day trailing mean.
3. **Holt-Winters Exponential Smoothing (`holt_winters_add_7d`):** Additive damped trend + weekly additive seasonality (`seasonal_periods=7`) estimated via `statsmodels`.

## 3. Validation Strategy (Rolling-Origin Backtesting)

- **Design:** 4 expanding-window folds, 30-day out-of-sample test horizon per fold, 30-day step size, strictly preserving temporal order with zero data leakage.
- **Metrics:** MAE, RMSE, and **WAPE** (`100 * sum(|y - yhat|) / sum(|y|)`), avoiding exclusive reliance on MAPE when low-volume segments can approach zero.

## 4. Prediction Intervals & Non-Staffing Caveat

- Empirical 80% (`±1.2816 * sigma`) and 95% (`±1.9600 * sigma`) prediction intervals are derived from rolling-origin out-of-sample residuals with horizon widening (`sqrt(1 + (h - 1) / 30)`).
- **Important Caveat:** Request volume forecasts represent expected incoming citizen demand, NOT staffing requirements. Translating volume into headcount requires labor, shift, and productivity data outside this dataset.

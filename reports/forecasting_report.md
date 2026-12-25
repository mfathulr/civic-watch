# Workload Forecasting Report - Civic Watch

## 1. Business Question

What is the expected citywide NYC 311 service request volume over the next 30, 60, and 90 days, and how accurately do statistical forecasting models outperform simple baselines?

## 2. Rolling-Origin Backtesting Results (4 Folds x 30-Day Horizon)

Evaluated on **720 daily observations** (`2025-01-03` to `2026-12-23`):

| Model | Folds | Mean MAE (req/day) | Mean RMSE (req/day) | Mean WAPE (%) |
| --- | --- | --- | --- | --- |
| `holt_winters_add_7d` (Selected) | 4 | **680.68** | **844.54** | **6.18%** |
| `seasonal_naive_7d` (Baseline 1) | 4 | 746.65 | 951.00 | 6.77% |
| `moving_average_14d` (Baseline 2) | 4 | 821.90 | 1,027.89 | 7.46% |

`holt_winters_add_7d` outperforms both baselines across every metric (-0.59 percentage points WAPE vs Seasonal Naive; -1.28 percentage points vs Moving Average).

## 3. 30 / 60 / 90-Day Demand Projections (`holt_winters_add_7d`)

| Horizon Band | Days | Projected Total Requests | 95% PI Lower | 95% PI Upper |
| --- | --- | --- | --- | --- |
| Days 1-30 | 30 | 301,642 | 240,812 | 362,472 |
| Days 31-60 | 30 | 299,653 | 220,697 | 378,608 |
| Days 61-90 | 30 | 302,817 | 209,228 | 396,407 |

## 4. Operational Interpretation & Limitations

- Citywide incoming volume is projected at roughly **~300,000 requests per 30-day block** (~10,000 requests/day), with uncertainty widening naturally across the 60-day and 90-day horizons.
- Severe winter weather events (e.g., sudden cold snaps driving `Heat/Hot Water` surges) can push actual volume toward the upper 95% prediction bound.
- **Limitation:** Demand forecasts do NOT equal staffing headcount recommendations without agency shift and capacity data.

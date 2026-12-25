# Civic Watch (DA03 - Public Service Operations Intelligence)

**Live Interactive Dashboard:** https://civic-watch.pages.dev

End-to-end public sector operations intelligence platform built on **NYC 311 Service Requests** (`erm2-nwe9`) and **Official 311 Service Level Agreements** (`cs9t-e3x8`), using a reproducible local-first **DuckDB + Parquet + SQL + Python + React** architecture.

---

## Highlights & Differentiating Methodology

- **Reproducible Keyset Ingestion:** Socrata SODA API client using deterministic `(created_date, unique_key)` keyset pagination, exponential backoff retries, immutable year/month Parquet snapshots, SHA-256 checksums, and `raw_meta.ingestion_runs` tracking.
- **Timestamp-Based Historical Backlog Reconstruction:** Reconstructs end-of-day open backlog using `created_timestamp <= t AND (closed_timestamp IS NULL OR closed_timestamp > t)` rather than current `status`.
- **Right-Censored Survival Analysis:** Vectorized Kaplan-Meier estimator (95% Greenwood CIs) + Bonferroni-adjusted Log-Rank tests proving substantial downward bias in naive closed-only medians (e.g., HPD `89.66h` naive vs `108.46h` KM median; DOT `27.78h` naive vs `54.41h` KM median).
- **Case-Mix-Adjusted Agency Benchmarking:** Indirect Observed-to-Expected (O/E) standardization + HC3-robust log-linear OLS controlling for `problem_group`, `borough`, and `is_weekend`.
- **Rolling-Origin Workload Forecasting:** 4-fold expanding-window backtesting on 720 continuous days (`2025-01-03` to `2026-12-23`), where Holt-Winters achieves **6.18% WAPE** (beating Seasonal Naive 6.77% and Moving Average 7.46%) with 30/60/90-day 80%/95% prediction intervals.
- **Dual SQL + Notebook Analytics:** Production star schema & marts in `sql/` mirrored by 9 executed Jupyter notebooks (`notebooks/`, Bahasa Indonesia explanations + English technical terms).
- **5-Page Interactive Web Dashboard:** Static **React + Vite + Tailwind + Recharts** app (`dashboards/web/`) reading curated JSON exports from DuckDB, ready for free deployment on Cloudflare Pages, Vercel, or GitHub Pages.

---

## Analytical Notebooks (`notebooks/`)

| Notebook | Analytical Focus |
| --- | --- |
| `01_data_profiling.ipynb` | Live API schema discovery (`descriptor_2` drift, `agency_name` SLA join key), completeness, and bounds |
| `02_demand_eda.ipynb` | Daily demand trends, weekday/weekend splits, and Pareto problem concentration |
| `03_resolution_analysis.ipynb` | Agency workload, cohort closure rate, median vs P90/mean skew |
| `04_backlog_analysis.ipynb` | Timestamp-reconstructed historical backlog, inflow/outflow, and aging buckets |
| `05_sla_analysis.ipynb` | Official SLA coverage (`MAPPED`/`UNMAPPED`/`NOT_MANAGED`), closed compliance vs open overdue rates |
| `06_geospatial_analysis.ipynb` | Borough performance, ZIP hotspot z-score quadrants, and interactive Folium map |
| `07_recurrence_analysis.ipynb` | ZIP-problem recurrence density, inter-arrival hours, and Borough x Problem Group heatmap |
| `08_survival_analysis.ipynb` | Kaplan-Meier survival curves, Bonferroni Log-Rank tests, case-mix O/E + HC3 OLS, Workload Pressure Index |
| `09_forecasting.ipynb` | 24-month daily series, 4-fold rolling-origin backtesting, and 30/60/90-day forecast fan chart |

---

## Executive Reports & Documentation

- **Executive Summary:** `reports/executive_summary.md`
- **Business Recommendations:** `reports/business_recommendations.md`
- **Geographic & Recurrence Report:** `reports/geographic_analysis.md`
- **Forecasting Report:** `reports/forecasting_report.md`
- **Architecture & Data Governance:** `docs/architecture/system_architecture.md`, `docs/architecture/data_model.md`, `docs/architecture/erd.md`, `docs/data/source_registry.md`, `docs/data/data_quality.md`, `docs/analytics/metric_dictionary.md`, `docs/analytics/statistical_methods.md`, `docs/analytics/forecasting_methodology.md`, `docs/decisions/decision_log.md`

---

## End-to-End Reproduction Guide

### 1. Python Environment & DuckDB Setup

```bash
uv venv --python 3.12 .venv
uv pip install --python .venv/Scripts/python.exe -e ".[dev]"
cp .env.example .env
python scripts/setup.py
```

### 2. Run End-to-End Data & Analytical Pipeline

#### Option A: Single-Command Full Refresh (Recommended)

Refresh live NYC 311 data, run all staging/DQ/warehouse/mart/forecasting steps, and regenerate `dashboards/web/public/data/dashboard_data.json` in one command:

```bash
# Fetch latest rolling 14-day window + 24-month forecast + export dashboard JSON
python scripts/refresh_all.py --days 14

# Fast local rebuild from existing raw snapshots (skip API download & forecast)
python scripts/refresh_all.py --skip-ingest --skip-forecast
```

Automated weekly refreshes are also configured via GitHub Actions in `.github/workflows/refresh_dashboard.yml` (runs every Monday at 06:00 UTC and supports manual `workflow_dispatch` triggers). Add `NYC_OPEN_DATA_APP_TOKEN` as a repository secret for higher Socrata API rate limits.

#### Option B: Step-by-Step Phase Execution

```bash
# Phase 01: Source discovery & bounded profiling
python scripts/profile_sources.py

# Phase 02: Reproducible ingestion (adjust date window as needed)
python scripts/ingest.py --source all --mode initial --start-date 2026-11-29 --end-date 2026-12-03
python scripts/ingest.py --source service_requests --mode incremental --end-date 2026-12-05

# Phase 03: Staging standardization & automated data quality checks
python scripts/run_quality_checks.py

# Phase 04 & 05: Star schema build, marts, and 1:1 reconciliation
python scripts/build_database.py
python scripts/build_marts.py

# Phase 08: 24-month daily series & 90-day workload forecast
python scripts/run_forecasting.py

# Phase 09: Export curated JSON/CSV bundle for the web dashboard
python scripts/export_dashboard_data.py
```

### 3. Run Automated Tests & Linter

```bash
pytest
ruff check src tests scripts
```

### 4. Run or Build the 5-Page Web Dashboard

```bash
cd dashboards/web
npm install
npm run dev      # Local interactive preview
npm run build    # Static production bundle in dashboards/web/dist/
```

---

## Disclaimer

This repository is an independent analytical simulation using public NYC Open Data datasets (`erm2-nwe9` and `cs9t-e3x8`). It is not an official New York City government performance assessment, does not measure employee productivity, and does not equate demand volume forecasts with staffing headcount requirements.

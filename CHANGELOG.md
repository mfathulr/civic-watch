# Changelog

All notable changes to **Civic Watch - Public Service Operations Intelligence** are documented in this file.

## [1.0.0] - Phase 10 & 11: Business Recommendations & Portfolio Release

### Added
- Structured evidence-based operational recommendations (`reports/business_recommendations.md`) and executive briefing (`reports/executive_summary.md`).
- Final portfolio-ready `README.md` with complete end-to-end reproduction guide, notebook index, and web dashboard launch instructions.
- Added `*.tsbuildinfo` to `.gitignore` and completed full end-to-end verification across Python tests, Ruff lint, TypeScript/Vite build, and em-dash hygiene.

## [0.10.0] - Phase 09: Executive Operations Web Dashboard

### Added
- Curated DuckDB-to-JSON/CSV dashboard exporter (`src/civic_watch/reporting/dashboard_exporter.py`, `scripts/export_dashboard_data.py`) and unit test (`tests/unit/test_dashboard_exporter.py`).
- Static 5-page React + Vite + Tailwind + Recharts web application (`dashboards/web/`) covering Executive Overview, Agency Performance (Case-Mix O/E + Kaplan-Meier), Backlog & SLA, Geographic Intel (ZIP Hotspots + Recurrence), and Demand & Planning (90-day Forecast + Backtest).
- Dashboard documentation (`dashboards/README.md`) and `DEC-013` recording the pivot from Power BI to a static web application.

## [0.9.0] - Phase 08: Workload Forecasting

### Added
- Server-side 24-month NYC 311 daily series extractor (`src/civic_watch/forecasting/series_extractor.py`).
- Baseline (Seasonal Naive 7d, Moving Average 14d) and Holt-Winters forecasting models with 4-fold rolling-origin backtesting and empirical 80%/95% prediction intervals (`src/civic_watch/forecasting/models.py`, `scripts/run_forecasting.py`).
- Executed forecasting notebook (`notebooks/09_forecasting.ipynb`), methodology guide (`docs/analytics/forecasting_methodology.md`), forecasting report (`reports/forecasting_report.md`), `DEC-012`, and unit tests (`tests/unit/test_forecasting.py`).

## [0.8.0] - Phase 07: Geospatial Intelligence & Recurrence Analysis

### Added
- Borough performance and ZIP-level problem recurrence SQL marts with inter-arrival hours (`sql/06_analytics/02_geographic_hotspot_and_recurrence.sql`).
- Geospatial hotspot z-score classification, recurrence summarization, and interactive Folium mapping (`src/civic_watch/geospatial/spatial_analysis.py`).
- Executed analytical notebooks (`notebooks/06_geospatial_analysis.ipynb`, `notebooks/07_recurrence_analysis.ipynb`) in Bahasa Indonesia with English technical terms.
- Geographic & recurrence report (`reports/geographic_analysis.md`) and unit tests (`tests/unit/test_geospatial_analysis.py`).

## [0.7.0] - Phase 06: Exploratory & Statistical Analysis

### Added
- Right-censored statistical cohort SQL extract (`sql/06_analytics/01_statistical_cohort_extract.sql`).
- Kaplan-Meier survival estimator with Greenwood 95% CIs and Mantel-Haenszel Log-Rank test (`src/civic_watch/analytics/survival.py`).
- Case-mix-adjusted agency benchmarking via indirect O/E standardization and HC3-robust log-linear OLS (`src/civic_watch/analytics/benchmarking.py`).
- Descriptive Workload Pressure Prioritization Index (`src/civic_watch/analytics/workload_pressure.py`).
- Executed analytical walkthrough notebook (`notebooks/08_survival_analysis.ipynb`), statistical methods documentation (`docs/analytics/statistical_methods.md`), `DEC-011`, and unit tests (`tests/unit/test_statistical_analytics.py`).

## [0.6.0] - Phase 05: Core SQL Analytics

### Added
- Analytical mart SQL scripts (`sql/05_marts/`: Demand, Agency Performance, Backlog & Aging, SLA Performance, Geographic Summary) and reconciliation validation (`sql/07_validation/01_reconcile_marts.sql`).
- Mart builder and CLI (`src/civic_watch/transformation/mart_builder.py`, `scripts/build_marts.py`) exporting curated Parquet marts to `data/processed/`.
- Four executed analytical walkthrough notebooks in Bahasa Indonesia with English technical terms (`02_demand_eda.ipynb`, `03_resolution_analysis.ipynb`, `04_backlog_analysis.ipynb`, `05_sla_analysis.ipynb`).
- Formal Metric Dictionary (`docs/analytics/metric_dictionary.md`) and end-to-end mart reconciliation test (`tests/integration/test_marts_reconciliation.py`).

## [0.5.0] - Phase 04: Analytical Database & Data Modeling

### Added
- Dimensional star schema SQL scripts (`sql/03_dimensions/`: `dim_date`, `dim_agency`, `dim_problem`, `dim_geography`, `dim_sla`).
- Canonical and supporting fact SQL scripts (`sql/04_facts/`: `fact_service_request`, `fact_daily_agency_demand`, `fact_daily_agency_backlog` with timestamp-based historical reconstruction, `fact_daily_problem_demand`, `fact_geographic_service`).
- Warehouse builder and referential integrity / reconciliation validator (`src/civic_watch/transformation/warehouse_builder.py`, `scripts/build_database.py`).
- End-to-end warehouse and historical backlog integration test (`tests/integration/test_warehouse_model.py`).
- Data model & Mermaid ERD documentation (`docs/architecture/data_model.md`, `docs/architecture/erd.md`) and `DEC-010`.

## [0.4.0] - Phase 03: Data Quality & Standardization

### Added
- Layered SQL staging scripts (`sql/01_staging/01_stg_service_requests.sql`, `02_stg_sla_rules.sql`, `03_stg_service_requests_sla_mapped.sql`) for overlap deduplication, standardization, SLA text parsing, and 1:1 hierarchical SLA mapping.
- Automated Data Quality Engine (`src/civic_watch/quality/checks.py`, `scripts/run_quality_checks.py`) running 10 core quality assertions and persisting results to `validation.data_quality_checks`.
- Automated data quality test suite (`tests/data_quality/test_staging_quality.py`).
- Data quality documentation (`docs/data/data_quality.md`) and `DEC-009`.

## [0.3.0] - Phase 02: Data Ingestion Engineering

### Added
- Socrata SODA API client with deterministic keyset pagination (`created_date`, `unique_key`), exponential backoff retries, and rate-limit controls (`src/civic_watch/ingestion/soda_client.py`).
- Immutable year/month partitioned Parquet snapshot store with SHA-256 checksums and DuckDB metadata tracker (`src/civic_watch/ingestion/snapshot_store.py`).
- Ingestion orchestrator supporting `initial`, `incremental` (with overlap window), and `reconcile` modes (`src/civic_watch/ingestion/pipeline.py`, `scripts/ingest.py`).
- Data lineage documentation (`docs/data/data_lineage.md`), `DEC-008`, and unit tests (`test_soda_client.py`, `test_snapshot_store.py`).

## [0.2.0] - Phase 01: Source Discovery & Data Profiling

### Added
- Socrata read-only source profiler (`src/civic_watch/ingestion/source_profiler.py`) and CLI (`scripts/profile_sources.py`).
- SQL source profiling queries (`sql/00_source_profiling/01_profile_service_requests.sql`, `02_profile_sla_and_coverage.sql`).
- Executed profiling walkthrough notebook (`notebooks/01_data_profiling.ipynb`) in Bahasa Indonesia with English technical terminology.
- Verified source documentation (`docs/data/source_registry.md`, `source_schema.md`, `data_dictionary.md`) and `DEC-007`.
- Unit tests for source schema validation and sample normalization (`tests/unit/test_source_profiler.py`).

### Fixed
- Aligned `config/data_sources.yaml` to live Socrata API fields (`descriptor_2` for Additional Details; `agency_name` for Official SLA join).

## [0.1.0] - Phase 00: Project Foundation

### Added
- Repository folder structure for SQL, Python modules, notebooks, docs, dashboards, reports, and tests.
- Python package configuration (`pyproject.toml`) and environment template (`.env.example`).
- YAML configuration layer (`config/project.yaml`, `data_sources.yaml`, `ingestion.yaml`, `quality_rules.yaml`, `metrics.yaml`).
- Configuration loader, structured logging setup, and DuckDB initialization module (`src/civic_watch/`).
- Architecture documentation and initial technical decision log (`docs/`).
- Pytest foundation with unit tests for configuration loading and DuckDB initialization.

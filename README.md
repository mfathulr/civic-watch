# Civic Watch (DA03 - Public Service Operations Intelligence)

End-to-end public sector operations analytics project built on **NYC 311 Service Requests** (`erm2-nwe9`) and **Official 311 Service Level Agreements** (`cs9t-e3x8`).

## Architecture Overview

- **Storage & Compute:** Local-first architecture using **DuckDB** (`database/da03.duckdb`) and partitioned **Parquet** snapshots (`data/raw/`).
- **Analytics Workflow:** Reproducible transformations and marts in **SQL** (`sql/`), paired with step-by-step analytical walkthroughs in **Jupyter Notebooks** (`notebooks/`).
- **Orchestration & Statistics:** Modular **Python 3.12+** package (`src/da03/`) with automated **Pytest** checks (`tests/`).
- **Business Intelligence:** 5-page executive and operational dashboard specification in `dashboards/powerbi/`.

## Repository Structure

```text
civic-watch/
├── config/          # YAML configuration (project, data sources, ingestion, quality, metrics)
├── data/            # Local data storage (gitignored: raw, staging, processed, exports)
├── database/        # DuckDB schema, seeds, migrations, and local da03.duckdb (gitignored)
├── dashboards/      # Power BI specifications, data model docs, and screenshots
├── docs/            # Architecture, data dictionary, metric dictionary, decision log
├── notebooks/       # Step-by-step analytical notebooks (Bahasa Indonesia + English terms)
├── outputs/         # Generated figures, tables, presentations (gitignored)
├── reports/         # Business-facing analytical reports and recommendations
├── scripts/         # CLI entrypoints for setup, ingestion, builds, and exports
├── sql/             # Layered SQL transformations (00_source_profiling through 07_validation)
├── src/da03/        # Reusable Python modules
└── tests/           # Unit, integration, and data quality tests
```

## Quick Start

1. Create a virtual environment and install dependencies:

```bash
uv venv --python 3.12
uv pip install -e ".[dev]"
```

2. Copy environment template:

```bash
cp .env.example .env
```

3. Initialize local directories and DuckDB schemas:

```bash
python scripts/setup.py
```

4. Run the test suite:

```bash
pytest
```

## Disclaimer

This repository is an independent analytical simulation using public NYC Open Data datasets. It is not an official New York City government performance assessment.

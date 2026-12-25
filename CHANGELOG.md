# Changelog

All notable changes to **DA03 - Public Service Operations Intelligence** are documented in this file.

## [0.2.0] - Phase 01: Source Discovery & Data Profiling

### Added
- Socrata read-only source profiler (`src/da03/ingestion/source_profiler.py`) and CLI (`scripts/profile_sources.py`).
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
- Configuration loader, structured logging setup, and DuckDB initialization module (`src/da03/`).
- Architecture documentation and initial technical decision log (`docs/`).
- Pytest foundation with unit tests for configuration loading and DuckDB initialization.

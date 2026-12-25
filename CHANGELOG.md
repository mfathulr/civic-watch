# Changelog

All notable changes to **DA03 - Public Service Operations Intelligence** are documented in this file.

## [0.1.0] - Phase 00: Project Foundation

### Added
- Repository folder structure for SQL, Python modules, notebooks, docs, dashboards, reports, and tests.
- Python package configuration (`pyproject.toml`) and environment template (`.env.example`).
- YAML configuration layer (`config/project.yaml`, `data_sources.yaml`, `ingestion.yaml`, `quality_rules.yaml`, `metrics.yaml`).
- Configuration loader, structured logging setup, and DuckDB initialization module (`src/da03/`).
- Architecture documentation and initial technical decision log (`docs/`).
- Pytest foundation with unit tests for configuration loading and DuckDB initialization.

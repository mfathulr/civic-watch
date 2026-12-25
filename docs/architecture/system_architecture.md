# System Architecture: Civic Watch - Public Service Operations Intelligence

## 1. Purpose

This document defines the local-first analytical architecture, data flow, storage conventions, and development workflow for Civic Watch.

## 2. Architecture Diagram

```mermaid
flowchart TD
    S1["NYC 311 SODA API (erm2-nwe9)"] --> ING["Python Ingestion Pipeline"]
    S2["NYC 311 Official SLA API (cs9t-e3x8)"] --> ING
    ING --> RAW["Immutable Raw Parquet Snapshots (data/raw/)"]
    ING --> META["Ingestion Metadata (raw_meta.ingestion_runs)"]
    RAW --> DQ["Data Quality & Reconciliation (SQL + Python Gates)"]
    DQ --> DB["DuckDB Analytical Database (database/civic_watch.duckdb)"]
    DB --> SQL["Layered SQL Transformations (sql/01_staging -> 05_marts)"]
    SQL --> MARTS["Curated Analytical Marts"]
    MARTS --> NB["Jupyter Notebooks (Step-by-Step Walkthroughs)"]
    MARTS --> PY["Python Analytics (Survival, Case-Mix, Geospatial, Forecasting)"]
    PY --> EXP["Curated JSON + CSV Exports (dashboards/web/public/data/)"]
    EXP --> WEB["5-Page Interactive Web Dashboard (Cloudflare Pages)"]
```

## 3. DuckDB Schema Layers

| Schema | Responsibility |
| --- | --- |
| `raw_meta` | Ingestion run metadata, checksums, date windows, and schema versions |
| `staging` | Standardized source records with explicit API-to-business field mapping |
| `intermediate` | Deduplicated, lifecycle-validated, and SLA-mapped records |
| `dimensions` | Conformed dimension tables (`dim_date`, `dim_agency`, `dim_problem`, `dim_geography`, `dim_sla`) |
| `facts` | Canonical `fact_service_request` and supporting daily/geographic fact tables |
| `marts` | Business-ready analytical marts for demand, performance, backlog, SLA, and geography |
| `validation` | Reconciliation views and data quality assertion outputs |

## 4. Development Workflow

1. **Configuration-Driven:** Endpoints, field mappings, quality bounds, and metric definitions live in `config/*.yaml`.
2. **Dual SQL + Notebook Analytics:** Production transformations live in `sql/`; analytical walkthroughs, statistical diagnostics, and visual explanations are mirrored in `notebooks/` (Markdown in Bahasa Indonesia, technical terms in English).
3. **Reproducibility:** Local `data/`, `database/civic_watch.duckdb`, and `outputs/` are excluded from Git and can be rebuilt end-to-end from raw source APIs.
4. **Quality Gates:** Core transformations, quality gates, and statistical helpers are covered by automated Pytest suites.

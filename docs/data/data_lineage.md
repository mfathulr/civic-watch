# Data Lineage & Snapshot Governance - Civic Watch

## 1. End-to-End Ingestion Lineage

```mermaid
flowchart LR
    API1["NYC 311 SODA API (erm2-nwe9)"] -->|"Keyset Pagination (created_date, unique_key)"| RAW1["data/raw/service_requests/year=YYYY/month=MM/snapshot_<run_id>.parquet"]
    API2["NYC 311 SLA API (cs9t-e3x8)"] -->|"Full Snapshot"| RAW2["data/raw/sla/sla_snapshot_<run_id>.parquet"]
    RAW1 -->|"SHA-256 + Row Count"| META["civic_watch.duckdb :: raw_meta.ingestion_runs"]
    RAW2 -->|"SHA-256 + Row Count"| META
    RAW1 -->|"Phase 03 Deduplication (latest run_id per unique_key)"| STG["staging.stg_service_requests"]
    RAW2 -->|"Phase 03 SLA Parsing & Deduplication"| STG2["staging.stg_sla_rules"]
```

## 2. Ingestion Modes

- **`initial`:** Extracts a configured `[start_date, end_date)` historical window (default 12 months if unspecified) using deterministic keyset pagination, writes immutable year/month Parquet snapshots, and logs each partition artifact in `raw_meta.ingestion_runs`.
- **`incremental`:** Automatically resolves `start_date = MAX(requested_date_end) - overlap_window_days` (default 7 days) from `raw_meta.ingestion_runs`, captures newly created and recently updated records, and writes immutable snapshots without overwriting historical files.
- **`reconcile`:** Re-extracts targeted historical windows so downstream validation can compare record counts and detect retroactive updates.

## 3. Immutability & Deduplication Contract

1. Raw snapshots under `data/raw/` are **immutable** and tagged with a unique `run_id` plus SHA-256 checksum.
2. Failed ingestion runs are **never silently discarded**: exceptions record `ingestion_status = 'FAILED'` in `raw_meta.ingestion_runs` before re-raising.
3. Because incremental runs intentionally include an overlap window, Phase 03 (`staging`) resolves the latest snapshot version per `unique_key` deterministically using `extraction_started_at` / snapshot ordering.

## 4. Execution Instructions

```bash
# Initial bounded load (SLA + NYC 311)
python scripts/ingest.py --source all --mode initial --start-date 2026-01-01 --end-date 2026-12-25

# Incremental refresh using configured 7-day overlap
python scripts/ingest.py --source service_requests --mode incremental
```

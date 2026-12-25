# Data Quality & Standardization Report - Civic Watch

Last verified against live ingested snapshots (`2026-11-26` to `2026-12-05`): **2026-12-25 UTC**.

## 1. Staging Transformations (`sql/01_staging/`)

1. **`staging.stg_service_requests`:**
   - Unions all immutable raw Parquet snapshots (`data/raw/service_requests/year=*/month=*/snapshot_*.parquet`).
   - Deduplicates overlapping snapshots deterministically per `request_id` (`unique_key`), retaining the latest `snapshot_run_ts`.
   - Standardizes `agency_code` and `borough` (mapping unknown/blank values to `UNSPECIFIED`), casts timestamps and WGS84 coordinates, and computes explicit quality flags without silently discarding records.
2. **`staging.stg_sla_rules`:**
   - Parses all 35 distinct text patterns in `cs9t-e3x8.sla_days` into `NUMERIC_DAYS`, `NUMERIC_HOURS` (converted to days via `hours / 24.0`), and `NOT_MANAGED` (`SLA Not Managed by 311`).
   - Deduplicates 4 duplicate key combinations (`3,563` raw rules -> `3,559` unique `sla_rule_key` rules).
3. **`staging.stg_service_requests_enriched`:**
   - Performs a strict **1:1 hierarchical LEFT JOIN** (`L4_EXACT` -> `L3_PROBLEM_DETAIL` -> `L2_PROBLEM_ONLY`) so row count never fans out.
   - Separates `sla_mapping_status` into `MAPPED`, `UNMAPPED`, and `NOT_MANAGED`.

## 2. Automated Data Quality Results (98,295 Unique Requests)

Executed via `python scripts/run_quality_checks.py` and recorded in `validation.data_quality_checks`:

| Check Name | Status | Observed Result | Policy / Handling |
| --- | --- | --- | --- |
| `pk_uniqueness_service_requests` | PASS | `98,295` rows, `0` duplicates | Deduplicated from `144,830` raw overlap rows |
| `pk_uniqueness_sla_rules` | PASS | `3,559` rows, `0` duplicates | Deduplicated from `3,563` raw SLA rules |
| `missing_critical_identifiers` | PASS | `0` rows | Hard gate |
| `timestamp_min_date_validity` | PASS | `0` rows before `2020-01-01` | Hard gate |
| `timestamp_ordering_non_negative` | WARN | `272` rows (`0.28%`) with `closed < created` | Flagged `has_negative_duration=TRUE`, `resolution_hours=NULL` |
| `status_vs_closed_timestamp_consistency` | WARN | `1,489` rows (`1.51%`) mismatched | Flagged `has_status_closed_mismatch=TRUE`; lifecycle metrics rely on timestamps |
| `coordinate_nyc_bounds_validity` | PASS | `96,822 / 98,295` (`98.50%`) valid NYC coords | Flagged `has_valid_coordinates` |
| `borough_domain_validity` | PASS | `0` invalid values | Normalized to 5 NYC boroughs + `UNSPECIFIED` |
| `sla_rule_parseability` | PASS | `0` unparseable rules | 100% of 35 SLA text patterns parsed |
| `join_cardinality_reconciliation` | PASS | `stg=98,295`, `enriched=98,295`, `diff=0` | Hard gate preventing many-to-many join fan-out |

## 3. Official SLA Coverage Breakdown

| `sla_mapping_status` | Request Count | Share (%) |
| --- | --- | --- |
| `MAPPED` | 75,556 | 76.87% |
| `UNMAPPED` | 22,123 | 22.51% |
| `NOT_MANAGED` | 616 | 0.63% |

## 4. Execution Instructions

```bash
python scripts/run_quality_checks.py
```

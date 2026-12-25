# Analytical Data Model - Civic Watch

Dimensional star schema built in **DuckDB** (`database/civic_watch.duckdb`) from validated Phase 03 staging tables.

## 1. Dimensions (`dimensions.*`)

| Table | Primary Key | Grain | Verified Live Rows |
| --- | --- | --- | --- |
| `dimensions.dim_date` | `date_key` (`YYYYMMDD`) | One calendar date (min created date to max date + 90d forecast horizon) | 118 |
| `dimensions.dim_agency` | `agency_key` (`MD5`) | One unique `(agency_code, agency_name)` with business `agency_group` | 14 |
| `dimensions.dim_problem` | `problem_key` (`MD5`) | One unique `(problem, problem_detail, additional_details)` with `problem_group` | 1,497 |
| `dimensions.dim_geography` | `geography_key` (`MD5`) | One unique `(borough, incident_zip, council_district, police_precinct, lat_5dp, lon_5dp)` with `geography_quality_status` | 46,864 |
| `dimensions.dim_sla` | `sla_key` (`MD5` + `'UNMAPPED'`) | One unique official SLA rule plus sentinel `'UNMAPPED'` row | 3,560 |

## 2. Facts (`facts.*`)

| Table | Primary / Composite Key | Grain | Verified Live Rows |
| --- | --- | --- | --- |
| `facts.fact_service_request` | `request_key` | One row per unique service request in the current snapshot | 98,295 |
| `facts.fact_daily_agency_demand` | `(date_key, agency_key)` | One agency per creation date | 122 |
| `facts.fact_daily_agency_backlog` | `(snapshot_date_key, agency_key)` | One agency per end-of-day historical snapshot date | 124 |
| `facts.fact_daily_problem_demand` | `(date_key, problem)` | One problem category per creation date | 1,184 |
| `facts.fact_geographic_service` | `(year_month, borough, incident_zip, problem)` | One geographic unit per month and problem | 16,055 |

## 3. Historical Backlog Reconstruction Rule (`DEC-003`)

`facts.fact_daily_agency_backlog` never filters on current `request_status`. For every observed end-of-day timestamp `t` (`23:59:59`):

- **Received:** `created_timestamp <= t`
- **Still Open at `t`:** `closed_timestamp IS NULL OR closed_timestamp > t`
- **Aging Buckets:** `0-1 days`, `2-7 days`, `8-30 days`, `31-60 days`, `61-90 days`, `>90 days` computed as `(t - created_timestamp)` in days.

## 4. Execution & Reconciliation

```bash
python scripts/build_database.py
```

All 9 automated referential integrity and aggregate reconciliation checks (`orphan_*_key = 0`, `diff_stg_vs_fact = 0`, `diff_fact_vs_* = 0`) are enforced on every build.

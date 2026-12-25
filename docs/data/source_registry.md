# Source Registry & Feasibility Assessment - Civic Watch

Last verified against live NYC Open Data Socrata SODA API: **2026-12-25 UTC**.

## 1. Registered Data Sources

| Source Key | Dataset Name | Dataset ID | Endpoint | Live Row Count | Columns | Last Updated (UTC) | Cadence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `nyc_311_service_requests` | 311 Service Requests from 2020 to Present | `erm2-nwe9` | `https://data.cityofnewyork.us/resource/erm2-nwe9.json` | 23,595,816 | 44 | `2026-12-25T02:32:31+00:00` | Daily |
| `nyc_311_sla` | 311 Service Level Agreements | `cs9t-e3x8` | `https://data.cityofnewyork.us/resource/cs9t-e3x8.json` | 3,563 | 5 | `2024-03-05T20:10:53+00:00` | Periodic |

## 2. Temporal Coverage (`erm2-nwe9`)

- **Minimum `created_date`:** `2020-01-01T00:00:00.000`
- **Maximum `created_date`:** `2026-12-24T02:05:58.000`
- **Bounded Profiling Sample:** 5,000 most recent records (`2026-12-23 14:24:09` to `2026-12-24 02:05:58`).

## 3. Key Discovery Findings

1. **API Schema Drift Caught (`descriptor_2`):**
   - NYC Open Data UI displays `"Additional Details"`, while the live SODA API backend `fieldName` is `descriptor_2` (not `additional_details`).
   - `config/data_sources.yaml` has been updated to map `descriptor_2 -> additional_details`.
2. **Agency Join Key Mismatch (`agency` vs `agency_name`):**
   - `erm2-nwe9.agency` stores acronyms (`NYPD`, `HPD`, `DSNY`), while `cs9t-e3x8.agency` stores full agency names (`New York City Police Department`, `Department of Housing Preservation and Development`).
   - Joining on acronym yields **0.0%** coverage. Joining on normalized `erm2-nwe9.agency_name = cs9t-e3x8.agency` increases preliminary sample coverage to **95.80%** at `(agency_name, problem)` and **89.10%** at `(agency_name, problem, problem_detail)`.
3. **SLA Text Format & Duplicates (`cs9t-e3x8`):**
   - `sla_days` is stored as `text`, containing mixed units (`4 days`, `8 hours`, `1 day`) and 761 rules labeled `SLA Not Managed by 311`.
   - 87.52% of sampled requests match an SLA rule with a parseable numeric duration; remaining records must be explicitly labeled `UNMAPPED` or `NOT_MANAGED`.
   - 4 duplicate combinations exist across `(agency, problem, problem_details, additional_details)` (3,563 rows vs 3,559 unique keys) and must be deduplicated in Phase 03.
4. **Completeness & Lifecycle Quality (5,000-row sample):**
   - `unique_key` duplicates: `0`
   - Negative durations (`closed_date < created_date`): `0`
   - Open / null `closed_date`: `46.74%` (confirms necessity of right-censored survival analysis and timestamp-based historical backlog reconstruction)
   - Null coordinates: `0.96%`; out-of-NYC-bounds coordinates: `0`
   - Null `descriptor_2`: `58.94%` (expected; optional third hierarchy level)

## 4. Ingestion Feasibility Assessment (Phase 02 Readiness)

- **Feasible:** Both SODA endpoints respond reliably over HTTPS without mandatory authentication for bounded queries, and support optional `X-App-Token` for higher rate limits.
- **Recommended Strategy:** Start Phase 02 with a **12-month development window** partitioned by year/month, using deterministic keyset pagination on `(created_date, unique_key)` with an overlap window and idempotent Parquet snapshot writes.

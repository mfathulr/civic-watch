# Metric Dictionary - Civic Watch

Formal KPI definitions, calculation grains, SQL sources, and known limitations for **Civic Watch - Public Service Operations Intelligence**.

---

## 1. Demand Metrics

| Metric | Mart / Source | Grain | Formula / Definition | Limitations |
| --- | --- | --- | --- | --- |
| `total_requests` / `new_requests` | `marts.mart_demand_daily` | Creation date | `COUNT(DISTINCT request_key)` created in period | Reflects reported 311 demand, not underlying physical incident rate |
| `rolling_7d_avg_requests` | `marts.mart_demand_daily` | Creation date | 7-day trailing moving average of `new_requests` | Edge dates at start of window use fewer than 7 days |
| `dod_growth_pct` | `marts.mart_demand_daily` | Creation date | `100 * (Requests_t - Requests_{t-1}) / Requests_{t-1}` | Sensitive to weekday/weekend swings |
| `request_share_pct` | `marts.mart_demand_problem_pareto` | Problem | `100 * Requests_problem / Requests_citywide` | Depends on agency problem taxonomy |
| `cumulative_share_pct` | `marts.mart_demand_problem_pareto` | Problem | Running Pareto share ordered by `total_requests DESC` | Taxonomy changes over time affect long-horizon comparisons |

---

## 2. Resolution & Agency Performance Metrics

| Metric | Mart / Source | Grain | Formula / Definition | Limitations |
| --- | --- | --- | --- | --- |
| `cohort_closure_rate_pct` | `marts.mart_agency_performance` | Agency | `100 * closed_requests / total_requests` within creation cohort | Recent cohorts have lower closure rates due to right-censoring |
| `median_resolution_hours` | `marts.mart_agency_performance` | Agency | `MEDIAN(resolution_hours)` among closed requests with valid non-negative duration | Excludes open (right-censored) requests; complement with survival analysis (`08_survival_analysis.ipynb`) |
| `p90_resolution_hours` | `marts.mart_agency_performance` | Agency | `QUANTILE_CONT(resolution_hours, 0.90)` among valid closed requests | Sensitive to long-tail complex cases |
| `mean_resolution_hours` | `marts.mart_agency_performance` | Agency | `AVG(resolution_hours)` among valid closed requests | Heavily skewed by extreme tail; never use alone to rank agencies |

---

## 3. Backlog & Aging Metrics

| Metric | Mart / Source | Grain | Formula / Definition | Limitations |
| --- | --- | --- | --- | --- |
| `open_backlog_count` | `marts.mart_backlog_daily_trend` | `(snapshot_date, agency)` | Count of requests where `created_timestamp <= t AND (closed_timestamp IS NULL OR closed_timestamp > t)` | Bounded by the start date of the ingested window |
| `net_backlog_change` | `marts.mart_backlog_daily_trend` | `(snapshot_date, agency)` | `new_requests_on_date - closed_requests_on_date` | Requires consistent daily cutoff |
| `dod_backlog_growth_pct` | `marts.mart_backlog_daily_trend` | `(snapshot_date, agency)` | `100 * (B_t - B_{t-1}) / B_{t-1}` | Volatile on small agency backlogs |
| `aging_bucket` | `marts.mart_backlog_current_aging` | `(agency, problem, bucket)` | Elapsed days since creation at snapshot cutoff (`0-1d`, `2-7d`, `8-30d`, `31-60d`, `61-90d`, `>90d`) | Analytical bands, not official government SLA thresholds |

---

## 4. SLA Metrics

| Metric | Mart / Source | Grain | Formula / Definition | Limitations |
| --- | --- | --- | --- | --- |
| `sla_coverage_pct` | `marts.mart_sla_performance` | `(agency, problem)` | `100 * mapped_requests / total_requests` | Official SLA table last updated March 2024; `UNMAPPED` & `NOT_MANAGED` reported separately |
| `closed_sla_compliance_pct` | `marts.mart_sla_performance` | `(agency, problem)` | `100 * closed_within_sla / eligible_closed_requests` | Applies only to mapped closed requests with valid duration |
| `open_overdue_rate_pct` | `marts.mart_sla_performance` | `(agency, problem)` | `100 * overdue_open_requests / eligible_open_requests` | Kept strictly separate from closed SLA compliance |
| `median_breach_hours_when_breached` | `marts.mart_sla_performance` | `(agency, problem)` | `MEDIAN(GREATEST(0, resolution_hours - official_sla_hours))` among breached closed requests | Evaluated only on breached subset |

---

## 5. Geographic Metrics

| Metric | Mart / Source | Grain | Formula / Definition | Limitations |
| --- | --- | --- | --- | --- |
| `total_requests` (Geo) | `marts.mart_geographic_summary` | `(borough, incident_zip)` | Request volume by borough and ZIP code | Raw counts are not population-adjusted |
| `valid_coord_pct` | `marts.mart_geographic_summary` | `(borough, incident_zip)` | `100 * valid_coord_requests / total_requests` | Indicates spatial mapping reliability per area |
| `dominant_problem` | `marts.mart_geographic_summary` | `(borough, incident_zip)` | Highest-volume problem category per `(borough, incident_zip)` | Ties broken alphabetically |

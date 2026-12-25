-- Purpose: Build Backlog & Aging Intelligence marts (historical daily trend + current snapshot aging breakdown).
-- Sources: facts.fact_daily_agency_backlog, facts.fact_service_request, dimensions.dim_agency, dimensions.dim_problem
-- Targets: marts.mart_backlog_daily_trend, marts.mart_backlog_current_aging
-- Grain:
--   mart_backlog_daily_trend: One row per (snapshot_date_key, agency_key).
--   mart_backlog_current_aging: One row per (agency_code, problem, aging_bucket) for open requests at current snapshot.

CREATE OR REPLACE TABLE marts.mart_backlog_daily_trend AS
SELECT
    b.snapshot_date_key,
    b.snapshot_date,
    b.agency_key,
    a.agency_code,
    a.agency_name,
    b.open_backlog_count,
    b.new_requests_on_date,
    b.closed_requests_on_date,
    b.net_backlog_change,
    ROUND(
        CASE
            WHEN LAG(b.open_backlog_count) OVER (PARTITION BY b.agency_key ORDER BY b.snapshot_date) > 0
            THEN 100.0
                 * (b.open_backlog_count - LAG(b.open_backlog_count) OVER (PARTITION BY b.agency_key ORDER BY b.snapshot_date))
                 / LAG(b.open_backlog_count) OVER (PARTITION BY b.agency_key ORDER BY b.snapshot_date)
            ELSE NULL
        END,
        2
    ) AS dod_backlog_growth_pct,
    b.backlog_age_0_1d,
    b.backlog_age_2_7d,
    b.backlog_age_8_30d,
    b.backlog_age_31_60d,
    b.backlog_age_61_90d,
    b.backlog_age_gt_90d,
    b.overdue_open_count
FROM facts.fact_daily_agency_backlog b
INNER JOIN dimensions.dim_agency a
    ON b.agency_key = a.agency_key
ORDER BY b.snapshot_date, b.open_backlog_count DESC;

CREATE OR REPLACE TABLE marts.mart_backlog_current_aging AS
SELECT
    a.agency_code,
    a.agency_name,
    p.problem,
    p.problem_group,
    COALESCE(f.aging_bucket, 'Unknown') AS aging_bucket,
    COUNT(*) AS open_request_count,
    SUM(CASE WHEN f.is_overdue_open = TRUE THEN 1 ELSE 0 END) AS overdue_open_count,
    ROUND(MEDIAN(f.current_age_hours), 2) AS median_open_age_hours,
    ROUND(MAX(f.current_age_hours), 2) AS max_open_age_hours
FROM facts.fact_service_request f
INNER JOIN dimensions.dim_agency a
    ON f.agency_key = a.agency_key
INNER JOIN dimensions.dim_problem p
    ON f.problem_key = p.problem_key
WHERE f.is_open
GROUP BY 1, 2, 3, 4, 5
ORDER BY open_request_count DESC;

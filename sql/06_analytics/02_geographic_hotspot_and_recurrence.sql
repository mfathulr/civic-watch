-- Purpose: Build borough-level geographic performance mart and ZIP-level problem recurrence mart with inter-arrival times.
-- Sources: facts.fact_service_request, dimensions.dim_geography, dimensions.dim_problem, dimensions.dim_date
-- Targets: marts.mart_geo_borough_performance, marts.mart_geo_zip_recurrence
-- Caveat: Recurring requests in one ZIP do not prove identical physical incidents (dataset has no incident identity across requests).

CREATE OR REPLACE TABLE marts.mart_geo_borough_performance AS
WITH base AS (
    SELECT
        g.borough,
        COUNT(*) AS total_requests,
        SUM(CASE WHEN f.is_closed THEN 1 ELSE 0 END) AS closed_requests,
        SUM(CASE WHEN f.is_open THEN 1 ELSE 0 END) AS open_requests,
        SUM(CASE WHEN f.has_valid_coordinates THEN 1 ELSE 0 END) AS valid_coord_requests,
        SUM(CASE WHEN f.is_closed AND f.sla_mapping_status = 'MAPPED' AND f.resolution_hours IS NOT NULL THEN 1 ELSE 0 END) AS eligible_closed_sla,
        SUM(CASE WHEN f.is_closed AND f.sla_met = TRUE THEN 1 ELSE 0 END) AS closed_within_sla,
        SUM(CASE WHEN f.is_open AND f.sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) AS eligible_open_sla,
        SUM(CASE WHEN f.is_open AND f.is_overdue_open = TRUE THEN 1 ELSE 0 END) AS overdue_open,
        MEDIAN(f.resolution_hours) AS median_resolution_hours,
        QUANTILE_CONT(f.resolution_hours, 0.90) AS p90_resolution_hours
    FROM facts.fact_service_request f
    INNER JOIN dimensions.dim_geography g
        ON f.geography_key = g.geography_key
    GROUP BY 1
),
totals AS (
    SELECT SUM(total_requests) AS citywide_total FROM base
)
SELECT
    b.borough,
    b.total_requests,
    ROUND(100.0 * b.total_requests / t.citywide_total, 2) AS demand_share_pct,
    b.closed_requests,
    b.open_requests,
    ROUND(100.0 * b.closed_requests / b.total_requests, 2) AS cohort_closure_rate_pct,
    ROUND(100.0 * b.valid_coord_requests / b.total_requests, 2) AS valid_coord_pct,
    ROUND(b.median_resolution_hours, 2) AS median_resolution_hours,
    ROUND(b.p90_resolution_hours, 2) AS p90_resolution_hours,
    ROUND(
        CASE WHEN b.eligible_closed_sla > 0 THEN 100.0 * b.closed_within_sla / b.eligible_closed_sla ELSE NULL END,
        2
    ) AS closed_sla_compliance_pct,
    ROUND(
        CASE WHEN b.eligible_open_sla > 0 THEN 100.0 * b.overdue_open / b.eligible_open_sla ELSE NULL END,
        2
    ) AS open_overdue_rate_pct
FROM base b
CROSS JOIN totals t
ORDER BY b.total_requests DESC;

CREATE OR REPLACE TABLE marts.mart_geo_zip_recurrence AS
WITH ordered AS (
    SELECT
        g.borough,
        g.incident_zip,
        p.problem,
        p.problem_group,
        f.created_timestamp,
        CAST(f.created_timestamp AS DATE) AS created_date,
        f.is_open,
        f.resolution_hours,
        DATEDIFF(
            'second',
            LAG(f.created_timestamp) OVER (
                PARTITION BY g.borough, g.incident_zip, p.problem
                ORDER BY f.created_timestamp, f.request_key
            ),
            f.created_timestamp
        ) / 3600.0 AS hours_since_prev_request
    FROM facts.fact_service_request f
    INNER JOIN dimensions.dim_geography g
        ON f.geography_key = g.geography_key
    INNER JOIN dimensions.dim_problem p
        ON f.problem_key = p.problem_key
    WHERE g.incident_zip <> 'UNSPECIFIED'
      AND f.has_valid_timestamps
)
SELECT
    borough,
    incident_zip,
    problem,
    problem_group,
    COUNT(*) AS total_requests,
    COUNT(DISTINCT created_date) AS active_days,
    ROUND(COUNT(*) * 1.0 / NULLIF(COUNT(DISTINCT created_date), 0), 2) AS requests_per_active_day,
    SUM(CASE WHEN is_open THEN 1 ELSE 0 END) AS open_requests,
    ROUND(MEDIAN(hours_since_prev_request), 2) AS median_hours_between_requests,
    ROUND(QUANTILE_CONT(hours_since_prev_request, 0.90), 2) AS p90_hours_between_requests,
    ROUND(MEDIAN(resolution_hours), 2) AS median_resolution_hours
FROM ordered
GROUP BY 1, 2, 3, 4
HAVING COUNT(*) >= 5
ORDER BY total_requests DESC;

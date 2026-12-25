-- Purpose: Build Agency Performance Intelligence mart with workload, cohort closure, resolution percentiles, and SLA metrics.
-- Sources: facts.fact_service_request, dimensions.dim_agency
-- Target: marts.mart_agency_performance
-- Grain: One row per agency_key.

CREATE OR REPLACE TABLE marts.mart_agency_performance AS
WITH agency_agg AS (
    SELECT
        f.agency_key,
        a.agency_code,
        a.agency_name,
        a.agency_group,
        COUNT(*) AS total_requests,
        SUM(CASE WHEN f.is_closed THEN 1 ELSE 0 END) AS closed_requests,
        SUM(CASE WHEN f.is_open THEN 1 ELSE 0 END) AS open_requests,
        SUM(CASE WHEN f.has_negative_duration THEN 1 ELSE 0 END) AS negative_duration_requests,
        MEDIAN(f.resolution_hours) AS median_resolution_hours,
        QUANTILE_CONT(f.resolution_hours, 0.90) AS p90_resolution_hours,
        AVG(f.resolution_hours) AS mean_resolution_hours,
        MEDIAN(f.current_age_hours) AS median_open_age_hours,
        SUM(CASE WHEN f.sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) AS mapped_sla_requests,
        SUM(CASE WHEN f.is_closed AND f.sla_mapping_status = 'MAPPED' AND f.resolution_hours IS NOT NULL THEN 1 ELSE 0 END) AS eligible_closed_sla_requests,
        SUM(CASE WHEN f.is_closed AND f.sla_met = TRUE THEN 1 ELSE 0 END) AS closed_within_sla_requests,
        SUM(CASE WHEN f.is_open AND f.sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) AS eligible_open_sla_requests,
        SUM(CASE WHEN f.is_open AND f.is_overdue_open = TRUE THEN 1 ELSE 0 END) AS overdue_open_requests
    FROM facts.fact_service_request f
    INNER JOIN dimensions.dim_agency a
        ON f.agency_key = a.agency_key
    GROUP BY 1, 2, 3, 4
),
totals AS (
    SELECT SUM(total_requests) AS citywide_total FROM agency_agg
)
SELECT
    ag.agency_key,
    ag.agency_code,
    ag.agency_name,
    ag.agency_group,
    ag.total_requests,
    ROUND(100.0 * ag.total_requests / t.citywide_total, 2) AS workload_share_pct,
    ag.closed_requests,
    ag.open_requests,
    ROUND(100.0 * ag.closed_requests / ag.total_requests, 2) AS cohort_closure_rate_pct,
    ag.negative_duration_requests,
    ROUND(ag.median_resolution_hours, 2) AS median_resolution_hours,
    ROUND(ag.p90_resolution_hours, 2) AS p90_resolution_hours,
    ROUND(ag.mean_resolution_hours, 2) AS mean_resolution_hours,
    ROUND(ag.median_open_age_hours, 2) AS median_open_age_hours,
    ROUND(100.0 * ag.mapped_sla_requests / ag.total_requests, 2) AS sla_coverage_pct,
    ag.eligible_closed_sla_requests,
    ROUND(
        CASE
            WHEN ag.eligible_closed_sla_requests > 0
            THEN 100.0 * ag.closed_within_sla_requests / ag.eligible_closed_sla_requests
            ELSE NULL
        END,
        2
    ) AS closed_sla_compliance_pct,
    ag.eligible_open_sla_requests,
    ag.overdue_open_requests,
    ROUND(
        CASE
            WHEN ag.eligible_open_sla_requests > 0
            THEN 100.0 * ag.overdue_open_requests / ag.eligible_open_sla_requests
            ELSE NULL
        END,
        2
    ) AS open_overdue_rate_pct
FROM agency_agg ag
CROSS JOIN totals t
ORDER BY ag.total_requests DESC;

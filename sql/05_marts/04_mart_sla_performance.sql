-- Purpose: Build SLA Performance mart separating closed SLA compliance from open overdue rates and reporting SLA coverage explicitly.
-- Sources: facts.fact_service_request, dimensions.dim_agency, dimensions.dim_problem
-- Target: marts.mart_sla_performance
-- Grain: One row per (agency_code, problem).

CREATE OR REPLACE TABLE marts.mart_sla_performance AS
SELECT
    a.agency_code,
    a.agency_name,
    p.problem,
    p.problem_group,
    COUNT(*) AS total_requests,
    SUM(CASE WHEN f.sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) AS mapped_requests,
    SUM(CASE WHEN f.sla_mapping_status = 'UNMAPPED' THEN 1 ELSE 0 END) AS unmapped_requests,
    SUM(CASE WHEN f.sla_mapping_status = 'NOT_MANAGED' THEN 1 ELSE 0 END) AS not_managed_requests,
    ROUND(
        100.0 * SUM(CASE WHEN f.sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) / COUNT(*),
        2
    ) AS sla_coverage_pct,
    SUM(CASE WHEN f.is_closed AND f.sla_mapping_status = 'MAPPED' AND f.resolution_hours IS NOT NULL THEN 1 ELSE 0 END) AS eligible_closed_requests,
    SUM(CASE WHEN f.is_closed AND f.sla_met = TRUE THEN 1 ELSE 0 END) AS closed_within_sla_requests,
    SUM(CASE WHEN f.is_closed AND f.sla_met = FALSE THEN 1 ELSE 0 END) AS closed_breached_sla_requests,
    ROUND(
        CASE
            WHEN SUM(CASE WHEN f.is_closed AND f.sla_mapping_status = 'MAPPED' AND f.resolution_hours IS NOT NULL THEN 1 ELSE 0 END) > 0
            THEN 100.0
                 * SUM(CASE WHEN f.is_closed AND f.sla_met = TRUE THEN 1 ELSE 0 END)
                 / SUM(CASE WHEN f.is_closed AND f.sla_mapping_status = 'MAPPED' AND f.resolution_hours IS NOT NULL THEN 1 ELSE 0 END)
            ELSE NULL
        END,
        2
    ) AS closed_sla_compliance_pct,
    ROUND(
        MEDIAN(CASE WHEN f.is_closed AND f.sla_met = FALSE THEN f.sla_breach_hours ELSE NULL END),
        2
    ) AS median_breach_hours_when_breached,
    ROUND(
        QUANTILE_CONT(CASE WHEN f.is_closed AND f.sla_met = FALSE THEN f.sla_breach_hours ELSE NULL END, 0.90),
        2
    ) AS p90_breach_hours_when_breached,
    SUM(CASE WHEN f.is_open AND f.sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) AS eligible_open_requests,
    SUM(CASE WHEN f.is_open AND f.is_overdue_open = TRUE THEN 1 ELSE 0 END) AS overdue_open_requests,
    ROUND(
        CASE
            WHEN SUM(CASE WHEN f.is_open AND f.sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) > 0
            THEN 100.0
                 * SUM(CASE WHEN f.is_open AND f.is_overdue_open = TRUE THEN 1 ELSE 0 END)
                 / SUM(CASE WHEN f.is_open AND f.sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END)
            ELSE NULL
        END,
        2
    ) AS open_overdue_rate_pct
FROM facts.fact_service_request f
INNER JOIN dimensions.dim_agency a
    ON f.agency_key = a.agency_key
INNER JOIN dimensions.dim_problem p
    ON f.problem_key = p.problem_key
GROUP BY 1, 2, 3, 4
ORDER BY total_requests DESC;

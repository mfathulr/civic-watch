-- Purpose: Build daily problem category demand aggregate fact derived from canonical fact_service_request.
-- Sources: facts.fact_service_request, dimensions.dim_problem
-- Target: facts.fact_daily_problem_demand
-- Grain: One row per problem category per created_date_key.

CREATE OR REPLACE TABLE facts.fact_daily_problem_demand AS
SELECT
    f.created_date_key AS date_key,
    p.problem,
    p.problem_group,
    COUNT(*) AS new_requests,
    SUM(CASE WHEN f.is_closed THEN 1 ELSE 0 END) AS closed_cohort_requests,
    SUM(CASE WHEN f.is_open THEN 1 ELSE 0 END) AS open_cohort_requests,
    SUM(CASE WHEN f.sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) AS mapped_sla_requests,
    SUM(CASE WHEN f.sla_met = TRUE THEN 1 ELSE 0 END) AS sla_met_requests,
    MEDIAN(f.resolution_hours) AS median_resolution_hours,
    QUANTILE_CONT(f.resolution_hours, 0.90) AS p90_resolution_hours
FROM facts.fact_service_request f
INNER JOIN dimensions.dim_problem p
    ON f.problem_key = p.problem_key
GROUP BY 1, 2, 3
ORDER BY 1, 2;

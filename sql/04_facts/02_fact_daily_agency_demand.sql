-- Purpose: Build daily agency demand aggregate fact derived strictly from canonical fact_service_request.
-- Source: facts.fact_service_request
-- Target: facts.fact_daily_agency_demand
-- Grain: One row per agency_key per created_date_key.

CREATE OR REPLACE TABLE facts.fact_daily_agency_demand AS
SELECT
    created_date_key AS date_key,
    agency_key,
    COUNT(*) AS new_requests,
    SUM(CASE WHEN is_closed THEN 1 ELSE 0 END) AS closed_cohort_requests,
    SUM(CASE WHEN is_open THEN 1 ELSE 0 END) AS open_cohort_requests,
    SUM(CASE WHEN sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) AS mapped_sla_requests,
    SUM(CASE WHEN sla_met = TRUE THEN 1 ELSE 0 END) AS sla_met_requests,
    SUM(CASE WHEN has_valid_coordinates THEN 1 ELSE 0 END) AS valid_coord_requests,
    MEDIAN(resolution_hours) AS median_resolution_hours,
    QUANTILE_CONT(resolution_hours, 0.90) AS p90_resolution_hours
FROM facts.fact_service_request
GROUP BY 1, 2
ORDER BY 1, 2;

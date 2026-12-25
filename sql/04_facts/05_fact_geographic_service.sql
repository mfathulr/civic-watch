-- Purpose: Build geographic service performance aggregate fact derived from canonical fact_service_request.
-- Sources: facts.fact_service_request, dimensions.dim_date, dimensions.dim_geography, dimensions.dim_problem
-- Target: facts.fact_geographic_service
-- Grain: One row per (year_month, borough, incident_zip, problem).

CREATE OR REPLACE TABLE facts.fact_geographic_service AS
SELECT
    d.year_month,
    g.borough,
    g.incident_zip,
    p.problem,
    p.problem_group,
    COUNT(*) AS total_requests,
    SUM(CASE WHEN f.is_closed THEN 1 ELSE 0 END) AS closed_requests,
    SUM(CASE WHEN f.is_open THEN 1 ELSE 0 END) AS open_requests,
    SUM(CASE WHEN f.has_valid_coordinates THEN 1 ELSE 0 END) AS valid_coord_requests,
    SUM(CASE WHEN f.sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) AS mapped_sla_requests,
    SUM(CASE WHEN f.sla_met = TRUE THEN 1 ELSE 0 END) AS sla_met_requests,
    MEDIAN(f.resolution_hours) AS median_resolution_hours,
    QUANTILE_CONT(f.resolution_hours, 0.90) AS p90_resolution_hours
FROM facts.fact_service_request f
INNER JOIN dimensions.dim_date d
    ON f.created_date_key = d.date_key
INNER JOIN dimensions.dim_geography g
    ON f.geography_key = g.geography_key
INNER JOIN dimensions.dim_problem p
    ON f.problem_key = p.problem_key
GROUP BY 1, 2, 3, 4, 5
ORDER BY 1, 2, 3, 4;

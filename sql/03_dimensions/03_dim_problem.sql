-- Purpose: Build conformed problem taxonomy dimension (Level 1 -> Level 3 hierarchy).
-- Source: staging.stg_service_requests_enriched
-- Target: dimensions.dim_problem
-- Grain: One row per unique (problem, problem_detail, additional_details) combination.

CREATE OR REPLACE TABLE dimensions.dim_problem AS
WITH distinct_problems AS (
    SELECT
        problem,
        COALESCE(problem_detail, 'Unspecified') AS problem_detail,
        COALESCE(additional_details, 'Unspecified') AS additional_details,
        MIN(CAST(created_timestamp AS DATE)) AS effective_start_date
    FROM staging.stg_service_requests_enriched
    GROUP BY 1, 2, 3
)
SELECT
    MD5(CONCAT_WS('|', problem, problem_detail, additional_details)) AS problem_key,
    problem,
    problem_detail,
    additional_details,
    CASE
        WHEN UPPER(problem) LIKE '%NOISE%' THEN 'Noise'
        WHEN UPPER(problem) LIKE '%PARKING%' OR UPPER(problem) LIKE '%DRIVEWAY%' OR UPPER(problem) LIKE '%TRAFFIC%' THEN 'Parking & Traffic'
        WHEN UPPER(problem) LIKE '%HEAT%' OR UPPER(problem) LIKE '%WATER%' OR UPPER(problem) LIKE '%PLUMBING%' OR UPPER(problem) LIKE '%HOUSING%' THEN 'Housing & Utilities'
        WHEN UPPER(problem) LIKE '%SANITATION%' OR UPPER(problem) LIKE '%TRASH%' OR UPPER(problem) LIKE '%DIRTY%' OR UPPER(problem) LIKE '%RODENT%' THEN 'Sanitation & Pests'
        WHEN UPPER(problem) LIKE '%STREET%' OR UPPER(problem) LIKE '%SIDEWALK%' OR UPPER(problem) LIKE '%TREE%' THEN 'Streets & Infrastructure'
        ELSE 'Other Service Problems'
    END AS problem_group,
    effective_start_date,
    CAST(NULL AS DATE) AS effective_end_date
FROM distinct_problems
ORDER BY problem, problem_detail, additional_details;

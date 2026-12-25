-- Purpose: Build canonical right-censored survival and case-mix analytical cohort table.
-- Sources: facts.fact_service_request, dimensions.dim_agency, dimensions.dim_problem, dimensions.dim_geography, dimensions.dim_date
-- Target: marts.mart_statistical_cohort
-- Grain: One row per valid service request (excluding negative duration anomalies from time-to-event analysis).

CREATE OR REPLACE TABLE marts.mart_statistical_cohort AS
SELECT
    f.request_key,
    d.date AS created_date,
    d.is_weekend,
    a.agency_code,
    a.agency_name,
    a.agency_group,
    p.problem,
    p.problem_group,
    g.borough,
    f.is_closed,
    f.is_open,
    f.sla_mapping_status,
    f.official_sla_hours,
    f.sla_met,
    f.is_overdue_open,
    CASE
        WHEN f.is_closed AND f.resolution_hours IS NOT NULL THEN 1
        WHEN f.is_open AND f.current_age_hours IS NOT NULL THEN 0
        ELSE NULL
    END AS event_observed,
    CASE
        WHEN f.is_closed AND f.resolution_hours IS NOT NULL THEN f.resolution_hours
        WHEN f.is_open AND f.current_age_hours IS NOT NULL THEN f.current_age_hours
        ELSE NULL
    END AS observed_duration_hours
FROM facts.fact_service_request f
INNER JOIN dimensions.dim_date d
    ON f.created_date_key = d.date_key
INNER JOIN dimensions.dim_agency a
    ON f.agency_key = a.agency_key
INNER JOIN dimensions.dim_problem p
    ON f.problem_key = p.problem_key
INNER JOIN dimensions.dim_geography g
    ON f.geography_key = g.geography_key
WHERE f.has_valid_timestamps
  AND (
      (f.is_closed AND f.resolution_hours IS NOT NULL)
      OR (f.is_open AND f.current_age_hours IS NOT NULL)
  );

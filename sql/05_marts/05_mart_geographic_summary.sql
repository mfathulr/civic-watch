-- Purpose: Build Geographic Summary mart by borough and ZIP code with data quality and performance indicators.
-- Sources: facts.fact_service_request, dimensions.dim_geography, dimensions.dim_problem
-- Target: marts.mart_geographic_summary
-- Grain: One row per (borough, incident_zip).

CREATE OR REPLACE TABLE marts.mart_geographic_summary AS
WITH geo_base AS (
    SELECT
        g.borough,
        g.incident_zip,
        COUNT(*) AS total_requests,
        SUM(CASE WHEN f.is_closed THEN 1 ELSE 0 END) AS closed_requests,
        SUM(CASE WHEN f.is_open THEN 1 ELSE 0 END) AS open_requests,
        SUM(CASE WHEN f.has_valid_coordinates THEN 1 ELSE 0 END) AS valid_coord_requests,
        SUM(CASE WHEN f.sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) AS mapped_sla_requests,
        SUM(CASE WHEN f.is_closed AND f.sla_mapping_status = 'MAPPED' AND f.resolution_hours IS NOT NULL THEN 1 ELSE 0 END) AS eligible_closed_sla_requests,
        SUM(CASE WHEN f.is_closed AND f.sla_met = TRUE THEN 1 ELSE 0 END) AS closed_within_sla_requests,
        MEDIAN(f.resolution_hours) AS median_resolution_hours,
        QUANTILE_CONT(f.resolution_hours, 0.90) AS p90_resolution_hours,
        AVG(CASE WHEN f.has_valid_coordinates THEN g.latitude ELSE NULL END) AS centroid_lat,
        AVG(CASE WHEN f.has_valid_coordinates THEN g.longitude ELSE NULL END) AS centroid_lon
    FROM facts.fact_service_request f
    INNER JOIN dimensions.dim_geography g
        ON f.geography_key = g.geography_key
    GROUP BY 1, 2
),
top_problem AS (
    SELECT
        borough,
        incident_zip,
        problem AS dominant_problem
    FROM (
        SELECT
            g.borough,
            g.incident_zip,
            p.problem,
            COUNT(*) AS prob_count,
            ROW_NUMBER() OVER (
                PARTITION BY g.borough, g.incident_zip
                ORDER BY COUNT(*) DESC, p.problem ASC
            ) AS rn
        FROM facts.fact_service_request f
        INNER JOIN dimensions.dim_geography g
            ON f.geography_key = g.geography_key
        INNER JOIN dimensions.dim_problem p
            ON f.problem_key = p.problem_key
        GROUP BY 1, 2, 3
    ) ranked
    WHERE rn = 1
)
SELECT
    gb.borough,
    gb.incident_zip,
    gb.total_requests,
    gb.closed_requests,
    gb.open_requests,
    ROUND(100.0 * gb.closed_requests / gb.total_requests, 2) AS cohort_closure_rate_pct,
    ROUND(100.0 * gb.valid_coord_requests / gb.total_requests, 2) AS valid_coord_pct,
    ROUND(gb.median_resolution_hours, 2) AS median_resolution_hours,
    ROUND(gb.p90_resolution_hours, 2) AS p90_resolution_hours,
    ROUND(
        CASE
            WHEN gb.eligible_closed_sla_requests > 0
            THEN 100.0 * gb.closed_within_sla_requests / gb.eligible_closed_sla_requests
            ELSE NULL
        END,
        2
    ) AS closed_sla_compliance_pct,
    tp.dominant_problem,
    ROUND(gb.centroid_lat, 5) AS centroid_lat,
    ROUND(gb.centroid_lon, 5) AS centroid_lon
FROM geo_base gb
LEFT JOIN top_problem tp
    ON gb.borough = tp.borough
   AND gb.incident_zip = tp.incident_zip
ORDER BY gb.total_requests DESC;

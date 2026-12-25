-- Purpose: Build Demand Intelligence marts (daily citywide trend + Pareto problem concentration).
-- Sources: facts.fact_service_request, dimensions.dim_date, dimensions.dim_problem
-- Targets: marts.mart_demand_daily, marts.mart_demand_problem_pareto
-- Grain:
--   mart_demand_daily: One row per calendar creation date (date_key).
--   mart_demand_problem_pareto: One row per problem category.

CREATE OR REPLACE TABLE marts.mart_demand_daily AS
WITH daily AS (
    SELECT
        f.created_date_key AS date_key,
        d.date AS created_date,
        d.day_of_week,
        d.day_name,
        d.is_weekend,
        COUNT(*) AS new_requests,
        SUM(CASE WHEN f.is_closed THEN 1 ELSE 0 END) AS closed_cohort_requests,
        SUM(CASE WHEN f.is_open THEN 1 ELSE 0 END) AS open_cohort_requests,
        SUM(CASE WHEN f.sla_mapping_status = 'MAPPED' THEN 1 ELSE 0 END) AS mapped_sla_requests
    FROM facts.fact_service_request f
    INNER JOIN dimensions.dim_date d
        ON f.created_date_key = d.date_key
    GROUP BY 1, 2, 3, 4, 5
)
SELECT
    date_key,
    created_date,
    day_of_week,
    day_name,
    is_weekend,
    new_requests,
    closed_cohort_requests,
    open_cohort_requests,
    mapped_sla_requests,
    ROUND(
        AVG(new_requests) OVER (ORDER BY created_date ROWS BETWEEN 6 PRECEDING AND CURRENT ROW),
        2
    ) AS rolling_7d_avg_requests,
    ROUND(
        CASE
            WHEN LAG(new_requests) OVER (ORDER BY created_date) > 0
            THEN 100.0 * (new_requests - LAG(new_requests) OVER (ORDER BY created_date))
                 / LAG(new_requests) OVER (ORDER BY created_date)
            ELSE NULL
        END,
        2
    ) AS dod_growth_pct
FROM daily
ORDER BY created_date;

CREATE OR REPLACE TABLE marts.mart_demand_problem_pareto AS
WITH prob_counts AS (
    SELECT
        p.problem,
        p.problem_group,
        COUNT(*) AS total_requests,
        SUM(CASE WHEN f.is_closed THEN 1 ELSE 0 END) AS closed_requests,
        SUM(CASE WHEN f.is_open THEN 1 ELSE 0 END) AS open_requests,
        MEDIAN(f.resolution_hours) AS median_resolution_hours
    FROM facts.fact_service_request f
    INNER JOIN dimensions.dim_problem p
        ON f.problem_key = p.problem_key
    GROUP BY 1, 2
),
totals AS (
    SELECT SUM(total_requests) AS citywide_total FROM prob_counts
)
SELECT
    ROW_NUMBER() OVER (ORDER BY pc.total_requests DESC, pc.problem ASC) AS demand_rank,
    pc.problem,
    pc.problem_group,
    pc.total_requests,
    pc.closed_requests,
    pc.open_requests,
    ROUND(100.0 * pc.total_requests / t.citywide_total, 2) AS request_share_pct,
    ROUND(
        100.0 * SUM(pc.total_requests) OVER (ORDER BY pc.total_requests DESC, pc.problem ASC)
        / t.citywide_total,
        2
    ) AS cumulative_share_pct,
    ROUND(pc.median_resolution_hours, 2) AS median_resolution_hours
FROM prob_counts pc
CROSS JOIN totals t
ORDER BY demand_rank;

-- Purpose: Build calendar date dimension spanning observed request dates plus 90-day forecast horizon.
-- Source: staging.stg_service_requests_enriched
-- Target: dimensions.dim_date
-- Grain: One row per calendar date (date_key YYYYMMDD).

CREATE OR REPLACE TABLE dimensions.dim_date AS
WITH bounds AS (
    SELECT
        COALESCE(MIN(CAST(created_timestamp AS DATE)), DATE '2020-01-01') AS min_dt,
        COALESCE(
            GREATEST(
                MAX(CAST(created_timestamp AS DATE)),
                COALESCE(MAX(CAST(closed_timestamp AS DATE)), MAX(CAST(created_timestamp AS DATE)))
            ),
            CURRENT_DATE
        ) + INTERVAL 90 DAY AS max_dt
    FROM staging.stg_service_requests_enriched
    WHERE created_timestamp IS NOT NULL
),
calendar AS (
    SELECT CAST(gs AS DATE) AS dt
    FROM bounds,
         generate_series(min_dt, max_dt, INTERVAL 1 DAY) AS t(gs)
)
SELECT
    CAST(STRFTIME(dt, '%Y%m%d') AS INTEGER) AS date_key,
    dt AS date,
    EXTRACT(YEAR FROM dt)::INTEGER AS year,
    EXTRACT(QUARTER FROM dt)::INTEGER AS quarter,
    EXTRACT(MONTH FROM dt)::INTEGER AS month,
    STRFTIME(dt, '%B') AS month_name,
    STRFTIME(dt, '%Y-%m') AS year_month,
    EXTRACT(WEEK FROM dt)::INTEGER AS week,
    EXTRACT(ISODOW FROM dt)::INTEGER AS day_of_week,
    STRFTIME(dt, '%A') AS day_name,
    (EXTRACT(ISODOW FROM dt) IN (6, 7)) AS is_weekend
FROM calendar
ORDER BY date_key;

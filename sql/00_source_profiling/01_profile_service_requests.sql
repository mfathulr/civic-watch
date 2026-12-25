-- Purpose: Profile NYC 311 Service Requests bounded sample (completeness, PK uniqueness, timestamps, geography)
-- Input: data/raw/service_requests/sample_profile.parquet
-- Grain: Summary metrics across sampled service requests (1 row per unique_key expected)

WITH raw_sr AS (
    SELECT
        unique_key,
        TRY_CAST(created_date AS TIMESTAMP) AS created_ts,
        TRY_CAST(closed_date AS TIMESTAMP) AS closed_ts,
        status,
        agency,
        agency_name,
        complaint_type,
        descriptor,
        descriptor_2,
        borough,
        incident_zip,
        TRY_CAST(latitude AS DOUBLE) AS lat,
        TRY_CAST(longitude AS DOUBLE) AS lon,
        council_district,
        police_precinct
    FROM read_parquet('data/raw/service_requests/sample_profile.parquet')
)
SELECT
    COUNT(*) AS total_rows,
    COUNT(DISTINCT unique_key) AS distinct_unique_keys,
    COUNT(*) - COUNT(DISTINCT unique_key) AS duplicate_key_rows,
    MIN(created_ts) AS min_created_ts,
    MAX(created_ts) AS max_created_ts,
    SUM(CASE WHEN closed_ts IS NULL THEN 1 ELSE 0 END) AS open_or_null_closed_rows,
    ROUND(100.0 * SUM(CASE WHEN closed_ts IS NULL THEN 1 ELSE 0 END) / COUNT(*), 2) AS pct_open_or_null_closed,
    SUM(CASE WHEN closed_ts IS NOT NULL AND closed_ts < created_ts THEN 1 ELSE 0 END) AS negative_duration_rows,
    ROUND(100.0 * SUM(CASE WHEN descriptor IS NULL THEN 1 ELSE 0 END) / COUNT(*), 2) AS pct_null_descriptor,
    ROUND(100.0 * SUM(CASE WHEN descriptor_2 IS NULL THEN 1 ELSE 0 END) / COUNT(*), 2) AS pct_null_descriptor_2,
    ROUND(100.0 * SUM(CASE WHEN incident_zip IS NULL THEN 1 ELSE 0 END) / COUNT(*), 2) AS pct_null_zip,
    ROUND(100.0 * SUM(CASE WHEN lat IS NULL OR lon IS NULL THEN 1 ELSE 0 END) / COUNT(*), 2) AS pct_null_coords,
    SUM(
        CASE
            WHEN lat IS NOT NULL AND lon IS NOT NULL
                 AND (lat < 40.4774 OR lat > 40.9176 OR lon < -74.2591 OR lon > -73.7004)
            THEN 1 ELSE 0
        END
    ) AS out_of_nyc_bounds_coords
FROM raw_sr;

-- Purpose: Build canonical service request fact table with deterministic foreign keys, lifecycle metrics, and SLA indicators.
-- Source: staging.stg_service_requests_enriched
-- Target: facts.fact_service_request
-- Grain: One row per unique service request (request_key) in the current analytical snapshot.

CREATE OR REPLACE TABLE facts.fact_service_request AS
WITH cutoff AS (
    SELECT MAX(created_timestamp) AS snapshot_cutoff_timestamp
    FROM staging.stg_service_requests_enriched
),
enriched AS (
    SELECT
        sr.request_id AS request_key,
        CAST(STRFTIME(CAST(sr.created_timestamp AS DATE), '%Y%m%d') AS INTEGER) AS created_date_key,
        CASE
            WHEN sr.closed_timestamp IS NOT NULL
            THEN CAST(STRFTIME(CAST(sr.closed_timestamp AS DATE), '%Y%m%d') AS INTEGER)
            ELSE NULL
        END AS closed_date_key,
        MD5(CONCAT_WS('|', sr.agency_code, sr.agency_name)) AS agency_key,
        MD5(
            CONCAT_WS(
                '|',
                sr.problem,
                COALESCE(sr.problem_detail, 'Unspecified'),
                COALESCE(sr.additional_details, 'Unspecified')
            )
        ) AS problem_key,
        MD5(
            CONCAT_WS(
                '|',
                sr.borough,
                COALESCE(sr.incident_zip, 'UNSPECIFIED'),
                COALESCE(sr.council_district, 'UNSPECIFIED'),
                COALESCE(sr.police_precinct, 'UNSPECIFIED'),
                COALESCE(CAST(ROUND(sr.latitude, 5) AS VARCHAR), 'NULL'),
                COALESCE(CAST(ROUND(sr.longitude, 5) AS VARCHAR), 'NULL')
            )
        ) AS geography_key,
        COALESCE(sr.matched_sla_rule_key, 'UNMAPPED') AS sla_key,
        sr.created_timestamp,
        sr.closed_timestamp,
        c.snapshot_cutoff_timestamp,
        sr.request_status,
        sr.resolution_hours,
        CASE
            WHEN sr.is_open AND sr.created_timestamp IS NOT NULL
            THEN GREATEST(0.0, DATEDIFF('second', sr.created_timestamp, c.snapshot_cutoff_timestamp) / 3600.0)
            ELSE NULL
        END AS current_age_hours,
        sr.is_closed,
        sr.is_open,
        sr.has_valid_timestamps,
        sr.has_negative_duration,
        sr.has_status_closed_mismatch,
        sr.has_valid_coordinates,
        sr.has_valid_zip,
        sr.official_sla_days,
        sr.official_sla_hours,
        sr.sla_mapping_status,
        sr.sla_match_level,
        sr.sla_met,
        CASE
            WHEN sr.is_closed
                 AND sr.official_sla_hours IS NOT NULL
                 AND sr.resolution_hours IS NOT NULL
            THEN GREATEST(0.0, sr.resolution_hours - sr.official_sla_hours)
            ELSE NULL
        END AS sla_breach_hours,
        sr.snapshot_run_ts
    FROM staging.stg_service_requests_enriched sr
    CROSS JOIN cutoff c
)
SELECT
    request_key,
    created_date_key,
    closed_date_key,
    agency_key,
    problem_key,
    geography_key,
    sla_key,
    created_timestamp,
    closed_timestamp,
    snapshot_cutoff_timestamp,
    request_status,
    resolution_hours,
    current_age_hours,
    CASE
        WHEN NOT is_open OR current_age_hours IS NULL THEN NULL
        WHEN current_age_hours / 24.0 <= 1.0 THEN '0-1 days'
        WHEN current_age_hours / 24.0 <= 7.0 THEN '2-7 days'
        WHEN current_age_hours / 24.0 <= 30.0 THEN '8-30 days'
        WHEN current_age_hours / 24.0 <= 60.0 THEN '31-60 days'
        WHEN current_age_hours / 24.0 <= 90.0 THEN '61-90 days'
        ELSE '>90 days'
    END AS aging_bucket,
    is_closed,
    is_open,
    has_valid_timestamps,
    has_negative_duration,
    has_status_closed_mismatch,
    has_valid_coordinates,
    has_valid_zip,
    official_sla_days,
    official_sla_hours,
    sla_mapping_status,
    sla_match_level,
    sla_met,
    CASE
        WHEN is_open AND official_sla_hours IS NOT NULL AND current_age_hours IS NOT NULL
        THEN (current_age_hours > official_sla_hours)
        ELSE NULL
    END AS is_overdue_open,
    sla_breach_hours,
    snapshot_run_ts
FROM enriched;

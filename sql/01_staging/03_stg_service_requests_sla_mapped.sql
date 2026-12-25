-- Purpose: Enrich standardized service requests with official SLA rules via deterministic 1:1 hierarchical lookup.
-- Sources: staging.stg_service_requests, staging.stg_sla_rules
-- Target: staging.stg_service_requests_enriched
-- Grain: One row per unique service request (request_id). Cardinality strictly preserved 1:1.

CREATE OR REPLACE TABLE staging.stg_service_requests_enriched AS
WITH sla_level_4 AS (
    SELECT
        sla_rule_key,
        agency_name_norm,
        problem_norm,
        problem_detail_norm,
        additional_details_norm,
        sla_rule_type,
        official_sla_days,
        official_sla_hours
    FROM staging.stg_sla_rules
),
sla_level_3 AS (
    SELECT
        sla_rule_key,
        agency_name_norm,
        problem_norm,
        problem_detail_norm,
        sla_rule_type,
        official_sla_days,
        official_sla_hours
    FROM (
        SELECT
            sla_rule_key,
            agency_name_norm,
            problem_norm,
            problem_detail_norm,
            sla_rule_type,
            official_sla_days,
            official_sla_hours,
            ROW_NUMBER() OVER (
                PARTITION BY agency_name_norm, problem_norm, problem_detail_norm
                ORDER BY
                    CASE WHEN additional_details_norm = '' THEN 0 ELSE 1 END ASC,
                    CASE WHEN official_sla_days IS NOT NULL THEN 0 ELSE 1 END ASC,
                    official_sla_days ASC NULLS LAST
            ) AS rn
        FROM staging.stg_sla_rules
        WHERE additional_details_norm = ''
    ) sub
    WHERE rn = 1
),
sla_level_2 AS (
    SELECT
        sla_rule_key,
        agency_name_norm,
        problem_norm,
        sla_rule_type,
        official_sla_days,
        official_sla_hours
    FROM (
        SELECT
            sla_rule_key,
            agency_name_norm,
            problem_norm,
            sla_rule_type,
            official_sla_days,
            official_sla_hours,
            ROW_NUMBER() OVER (
                PARTITION BY agency_name_norm, problem_norm
                ORDER BY
                    CASE WHEN official_sla_days IS NOT NULL THEN 0 ELSE 1 END ASC,
                    official_sla_days ASC NULLS LAST
            ) AS rn
        FROM staging.stg_sla_rules
        WHERE problem_detail_norm = ''
          AND additional_details_norm = ''
    ) sub
    WHERE rn = 1
),
joined AS (
    SELECT
        sr.request_id,
        sr.created_timestamp,
        sr.closed_timestamp,
        sr.request_status,
        sr.agency_code,
        sr.agency_name,
        sr.problem,
        sr.problem_detail,
        sr.additional_details,
        sr.borough,
        sr.incident_zip,
        sr.latitude,
        sr.longitude,
        sr.location_raw,
        sr.council_district,
        sr.police_precinct,
        sr.resolution_hours,
        sr.is_closed,
        sr.is_open,
        sr.has_valid_timestamps,
        sr.has_negative_duration,
        sr.has_status_closed_mismatch,
        sr.has_valid_coordinates,
        sr.has_valid_zip,
        COALESCE(l4.sla_rule_key, l3.sla_rule_key, l2.sla_rule_key) AS matched_sla_rule_key,
        COALESCE(l4.sla_rule_type, l3.sla_rule_type, l2.sla_rule_type) AS matched_sla_rule_type,
        COALESCE(l4.official_sla_days, l3.official_sla_days, l2.official_sla_days) AS official_sla_days,
        COALESCE(l4.official_sla_hours, l3.official_sla_hours, l2.official_sla_hours) AS official_sla_hours,
        CASE
            WHEN l4.sla_rule_key IS NOT NULL THEN 'L4_EXACT'
            WHEN l3.sla_rule_key IS NOT NULL THEN 'L3_PROBLEM_DETAIL'
            WHEN l2.sla_rule_key IS NOT NULL THEN 'L2_PROBLEM_ONLY'
            ELSE 'NONE'
        END AS sla_match_level,
        sr.source_snapshot_file,
        sr.snapshot_run_ts
    FROM staging.stg_service_requests sr
    LEFT JOIN sla_level_4 l4
        ON sr.agency_name_norm = l4.agency_name_norm
        AND sr.problem_norm = l4.problem_norm
        AND sr.problem_detail_norm = l4.problem_detail_norm
        AND sr.additional_details_norm = l4.additional_details_norm
    LEFT JOIN sla_level_3 l3
        ON l4.sla_rule_key IS NULL
        AND sr.agency_name_norm = l3.agency_name_norm
        AND sr.problem_norm = l3.problem_norm
        AND sr.problem_detail_norm = l3.problem_detail_norm
    LEFT JOIN sla_level_2 l2
        ON l4.sla_rule_key IS NULL
        AND l3.sla_rule_key IS NULL
        AND sr.agency_name_norm = l2.agency_name_norm
        AND sr.problem_norm = l2.problem_norm
)
SELECT
    request_id,
    created_timestamp,
    closed_timestamp,
    request_status,
    agency_code,
    agency_name,
    problem,
    problem_detail,
    additional_details,
    borough,
    incident_zip,
    latitude,
    longitude,
    location_raw,
    council_district,
    police_precinct,
    resolution_hours,
    is_closed,
    is_open,
    has_valid_timestamps,
    has_negative_duration,
    has_status_closed_mismatch,
    has_valid_coordinates,
    has_valid_zip,
    matched_sla_rule_key,
    sla_match_level,
    official_sla_days,
    official_sla_hours,
    CASE
        WHEN matched_sla_rule_key IS NULL THEN 'UNMAPPED'
        WHEN matched_sla_rule_type = 'NOT_MANAGED' THEN 'NOT_MANAGED'
        WHEN official_sla_days IS NOT NULL THEN 'MAPPED'
        ELSE 'UNMAPPED'
    END AS sla_mapping_status,
    CASE
        WHEN is_closed AND official_sla_hours IS NOT NULL AND resolution_hours IS NOT NULL
        THEN (resolution_hours <= official_sla_hours)
        ELSE NULL
    END AS sla_met,
    source_snapshot_file,
    snapshot_run_ts
FROM joined;
